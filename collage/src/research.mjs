import path from 'node:path';
import { fetchJson, writeJson, runDir, ensureDir, slugify, log } from './util.mjs';

const WIKI = 'https://en.wikipedia.org/w/api.php';
const REST = 'https://en.wikipedia.org/api/rest_v1';
const q = (o) => new URLSearchParams({ format: 'json', formatversion: '2', ...o }).toString();

/** Resolve a free-text topic to a real article title. */
async function resolveTitle(topic) {
  const d = await fetchJson(`${WIKI}?${q({ action: 'query', list: 'search', srsearch: topic, srlimit: '5' })}`);
  const hits = d?.query?.search ?? [];
  if (!hits.length) throw new Error(`No Wikipedia article found for "${topic}"`);
  return { title: hits[0].title, alternatives: hits.slice(1).map((h) => h.title) };
}

/** Full plain-text article, split into sections on == headings ==. */
async function fetchSections(title) {
  const d = await fetchJson(
    `${WIKI}?${q({ action: 'query', prop: 'extracts', explaintext: '1', redirects: '1', titles: title })}`
  );
  const page = d?.query?.pages?.[0];
  if (!page || page.missing) throw new Error(`Article "${title}" has no extractable text`);
  const text = page.extract || '';

  const sections = [];
  let current = { title: 'Introduction', level: 1, text: '' };
  for (const line of text.split('\n')) {
    const m = /^(={2,6})\s*(.+?)\s*\1$/.exec(line.trim());
    if (m) {
      if (current.text.trim()) sections.push({ ...current, text: current.text.trim() });
      current = { title: m[2], level: m[1].length - 1, text: '' };
    } else current.text += line + '\n';
  }
  if (current.text.trim()) sections.push({ ...current, text: current.text.trim() });

  // Sections that are never narration material.
  const skip = /^(references|see also|notes|further reading|external links|bibliography|citations|gallery|sources)$/i;
  return { pageid: page.pageid, sections: sections.filter((s) => !skip.test(s.title)) };
}

/** Dates and numbers worth putting on screen as typewriter notes / stamp tags. */
function harvestFigures(sections) {
  const out = new Map();
  const patterns = [
    /\b(?:in|on|by|from|since|during)\s+((?:\d{1,2}\s+)?(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{3,4})\b/g,
    /\b(1[0-9]{3}|20[0-2][0-9])\b/g,
    /\b(\d[\d,.]*)\s?(metres|meters|m|feet|ft|km|miles|hectares|acres|tonnes)\b/gi,
  ];
  for (const s of sections.slice(0, 8)) {
    for (const re of patterns) {
      for (const m of s.text.matchAll(re)) {
        const val = (m[1] + (m[2] ? ' ' + m[2] : '')).trim();
        const i = Math.max(0, m.index - 90);
        if (!out.has(val)) out.set(val, { value: val, context: s.text.slice(i, m.index + 110).replace(/\s+/g, ' ').trim(), section: s.title });
      }
    }
  }
  return [...out.values()].slice(0, 40);
}

export async function research(topic, { slug = slugify(topic) } = {}) {
  log.step(`Research: ${topic}`);
  const { title, alternatives } = await resolveTitle(topic);
  log.ok(`Article: "${title}"${alternatives.length ? `  (also matched: ${alternatives.slice(0, 2).join(', ')})` : ''}`);

  const summary = await fetchJson(`${REST}/page/summary/${encodeURIComponent(title)}`);
  const { pageid, sections } = await fetchSections(title);
  log.ok(`${sections.length} usable sections, ${sections.reduce((n, s) => n + s.text.length, 0).toLocaleString()} chars`);

  const data = {
    topic, slug, fetchedAt: new Date().toISOString(),
    source: { site: 'en.wikipedia.org', title, pageid,
      url: summary?.content_urls?.desktop?.page ?? `https://en.wikipedia.org/wiki/${encodeURIComponent(title)}`,
      license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/' },
    description: summary?.description ?? null,
    coordinates: summary?.coordinates ?? null,
    extract: summary?.extract ?? '',
    sections: sections.map((s) => ({ title: s.title, text: s.text.slice(0, 4000) })),
    figures: harvestFigures(sections),
    searchTerms: [title, topic, ...(summary?.description ? [summary.description] : [])],
  };

  const dir = ensureDir(runDir(slug));
  const out = writeJson(path.join(dir, '00-research.json'), data);
  log.ok(`→ ${out}`);
  log.info(`${data.figures.length} dates/figures harvested for on-screen notes`);
  return data;
}

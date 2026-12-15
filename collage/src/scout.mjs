import { fetchJson, log } from './util.mjs';
import { classifyLicense } from './assets.mjs';

const WIKI = 'https://en.wikipedia.org/w/api.php';
const COMMONS = 'https://commons.wikimedia.org/w/api.php';

/**
 * Is a topic actually filmable?
 *
 * A topic is only worth scripting if it has (a) enough article to pull facts from and
 * (b) enough freely-licensed photography to cut up. This checks both before anyone
 * writes a word, which is much cheaper than finding out at the assets step.
 */
async function probe(topic) {
  const out = { topic, article: null, words: 0, sections: 0, images: 0, rejected: 0, licences: {}, verdict: '' };

  // --- article ---
  try {
    const s = await fetchJson(`${WIKI}?` + new URLSearchParams({
      action: 'query', format: 'json', formatversion: '2', list: 'search',
      srsearch: topic, srlimit: '1',
    }));
    const hit = s?.query?.search?.[0];
    if (!hit) { out.verdict = 'no article'; return out; }
    out.article = hit.title;
    out.words = hit.wordcount || 0;

    const e = await fetchJson(`${WIKI}?` + new URLSearchParams({
      action: 'query', format: 'json', formatversion: '2', prop: 'extracts',
      explaintext: '1', redirects: '1', titles: hit.title,
    }));
    const text = e?.query?.pages?.[0]?.extract || '';
    out.sections = (text.match(/^==[^=]/gm) || []).length;
  } catch (err) { out.verdict = `article lookup failed: ${err.message.slice(0, 40)}`; return out; }

  // --- freely-licensed imagery ---
  try {
    const url = `${COMMONS}?` + new URLSearchParams({
      action: 'query', format: 'json', formatversion: '2',
      generator: 'search', gsrsearch: `${out.article} filetype:bitmap`, gsrnamespace: '6', gsrlimit: '40',
      prop: 'imageinfo', iiprop: 'url|extmetadata|size|mime',
    });
    // Commons answers an overloaded search with HTTP 200 and an error body, not an
    // exception, so without this check a busy server reads as "no free images".
    let c;
    for (let attempt = 0; attempt < 4; attempt++) {
      c = await fetchJson(url);
      if (!c?.error) break;
      await new Promise((r) => setTimeout(r, 4000 * (attempt + 1)));
    }
    if (c?.error) throw new Error(c.error.code || 'commons error');
    for (const p of c?.query?.pages ?? []) {
      const ii = p.imageinfo?.[0];
      if (!ii || !/^image\/(jpeg|png|webp)$/.test(ii.mime || '')) continue;
      if ((ii.width || 0) < 640) { out.rejected++; continue; }
      const lic = classifyLicense(ii.extmetadata);
      if (!lic.ok) { out.rejected++; continue; }
      out.images++;
      out.licences[lic.id] = (out.licences[lic.id] || 0) + 1;
    }
  } catch (err) { out.verdict = `commons lookup failed: ${err.message.slice(0, 40)}`; return out; }

  // 6 usable images and a few thousand words is comfortably enough for a 60s film
  if (out.images >= 8 && out.words >= 1200) out.verdict = 'strong';
  else if (out.images >= 5 && out.words >= 600) out.verdict = 'workable';
  else if (out.images >= 5) out.verdict = 'thin article';
  else out.verdict = 'too few free images';
  return out;
}

export async function scout(topicsArg, flags = {}) {
  const topics = String(topicsArg || '').split(';').map((t) => t.trim()).filter(Boolean);
  if (!topics.length) throw new Error('Usage: collage scout "Topic one; Topic two"');
  log.step(`Scouting ${topics.length} topic(s) for article depth and free imagery`);
  const rows = [];
  for (const t of topics) {
    const r = await probe(t);
    rows.push(r);
    const mark = r.verdict === 'strong' ? '\x1b[32m●\x1b[0m'
      : r.verdict === 'workable' ? '\x1b[33m●\x1b[0m' : '\x1b[31m●\x1b[0m';
    console.log(`  ${mark} ${(r.article || t).slice(0, 34).padEnd(35)} ` +
      `${String(r.images).padStart(2)} imgs  ${String(r.words).padStart(5)} words  ` +
      `${String(r.sections).padStart(2)} sect  ${r.verdict}`);
  }
  rows.sort((a, b) => (b.images * 100 + Math.min(b.words, 6000) / 100) - (a.images * 100 + Math.min(a.words, 6000) / 100));
  return rows;
}

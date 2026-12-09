import fs from 'node:fs';
import path from 'node:path';
import { fetchJson, fetchBuffer, writeJson, readJson, runDir, ensureDir, exists, log } from './util.mjs';

const API = 'https://commons.wikimedia.org/w/api.php';
/* Wikimedia serves thumbnails only at these widths (https://w.wiki/GHai). */
const THUMB_WIDTH = 1280;

/* Only these may ship. NC and ND are rejected: an explainer that might be monetised or
   remixed cannot rely on them, and silently downgrading a licence is not an option. */
const ALLOWED = [
  { re: /^cc0/i,                      id: 'CC0-1.0',    attribution: false },
  { re: /^pd|public[\s-]?domain/i,    id: 'Public domain', attribution: false },
  { re: /^cc[-\s]?by[-\s]?sa[-\s]?([\d.]+)/i, id: 'CC BY-SA', attribution: true },
  { re: /^cc[-\s]?by[-\s]?([\d.]+)/i, id: 'CC BY',       attribution: true },
];
const FORBIDDEN = /(^|[-\s])(nc|nd)([-\s]|$)|fair[\s-]?use|non[\s-]?free|copyright|all rights reserved/i;

const stripHtml = (s) => (s || '')
  .replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ')
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/\s+/g, ' ').trim();

export function classifyLicense(ext) {
  const code = (ext?.License?.value || '').trim();
  const short = stripHtml(ext?.LicenseShortName?.value || '');
  const probe = code || short;
  if (!probe) return { ok: false, reason: 'no licence metadata' };
  if (FORBIDDEN.test(code) || FORBIDDEN.test(short))
    return { ok: false, reason: `not redistributable: ${short || code}` };
  for (const a of ALLOWED) {
    if (a.re.test(code) || a.re.test(short)) {
      return {
        ok: true, id: a.id, name: short || a.id, code: code || null,
        url: ext?.LicenseUrl?.value || null, attributionRequired: a.attribution,
      };
    }
  }
  return { ok: false, reason: `licence not on the allowlist: ${short || code}` };
}

async function searchCommons(term, limit = 25) {
  const url = `${API}?` + new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2',
    generator: 'search', gsrsearch: `${term} filetype:bitmap`, gsrnamespace: '6', gsrlimit: String(limit),
    // Only standard thumbnail widths are served; anything else returns HTTP 400.
    prop: 'imageinfo', iiprop: 'url|extmetadata|size|mime', iiurlwidth: String(THUMB_WIDTH),
  });
  const d = await fetchJson(url);
  return d?.query?.pages ?? [];
}

const BAD_TITLE = /\b(map|diagram|logo|flag|coat of arms|signature|stamp|banknote|coin|chart|graph|icon|seal)\b/i;

export async function assets(slug, flags = {}) {
  if (!slug) throw new Error('Usage: collage assets <slug>');
  const dir = runDir(slug);
  const researchFile = path.join(dir, '00-research.json');
  if (!exists(researchFile)) throw new Error(`Run research first: ${researchFile} missing`);
  const research = readJson(researchFile);

  const want = Number(flags.count || 6);
  const terms = [...new Set([research.source.title, research.topic, ...(flags.terms ? String(flags.terms).split(';') : [])])];

  log.step(`Photos for "${research.source.title}" — searching Commons`);
  const seen = new Map();
  const rejected = [];

  for (const term of terms) {
    let pages = [];
    try { pages = await searchCommons(term); }
    catch (e) { log.warn(`search "${term}" failed: ${e.message}`); continue; }

    for (const p of pages) {
      const ii = p.imageinfo?.[0];
      if (!ii || seen.has(p.title)) continue;
      const title = p.title.replace(/^File:/, '');
      if (!/^image\/(jpeg|png|webp)$/.test(ii.mime || '')) continue;
      if (ii.width < 640) { rejected.push({ title, reason: `too small (${ii.width}px)` }); continue; }
      if (BAD_TITLE.test(title)) { rejected.push({ title, reason: 'looks like a map/logo/diagram' }); continue; }

      const lic = classifyLicense(ii.extmetadata);
      if (!lic.ok) { rejected.push({ title, reason: lic.reason }); continue; }

      const author = stripHtml(ii.extmetadata?.Artist?.value) || 'Unknown author';
      seen.set(p.title, {
        title, pageid: p.pageid,
        descriptionUrl: ii.descriptionurl,
        sourceUrl: ii.thumburl || ii.url,
        fullUrl: ii.url,
        width: ii.thumbwidth || ii.width, height: ii.thumbheight || ii.height,
        mime: ii.mime,
        author,
        credit: stripHtml(ii.extmetadata?.Credit?.value) || null,
        license: lic.id, licenseName: lic.name, licenseUrl: lic.url,
        attributionRequired: lic.attributionRequired,
        matchedTerm: term,
      });
    }
    if (seen.size >= want * 3) break;
  }

  const all = [...seen.values()];
  log.ok(`${all.length} usable candidates, ${rejected.length} rejected on licence/quality`);
  for (const r of rejected.slice(0, 5)) log.info(`rejected: ${r.title.slice(0, 54)} — ${r.reason}`);
  if (!all.length) throw new Error('No freely-licensed images found. Try --terms "alt term;another"');

  // prefer images whose filename echoes the article title, then the largest
  const key = research.source.title.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
  const score = (a) => {
    const t = a.title.toLowerCase();
    return key.reduce((n, w) => n + (t.includes(w) ? 2 : 0), 0) + Math.min(3, a.width / 900);
  };
  all.sort((a, b) => score(b) - score(a));
  const chosen = all.slice(0, want);

  const rawDir = ensureDir(path.join(dir, 'assets', 'raw'));
  const downloaded = [];
  let i = 0;
  for (const a of chosen) {
    i++;
    const ext = a.mime === 'image/png' ? 'png' : a.mime === 'image/webp' ? 'webp' : 'jpg';
    const file = path.join(rawDir, `${String(i).padStart(2, '0')}-${a.title.replace(/[^\w.-]+/g, '_').slice(0, 48)}.${ext}`);
    if (!exists(file)) {
      let buf = null;
      for (const url of [a.sourceUrl, a.fullUrl].filter(Boolean)) {
        try { buf = await fetchBuffer(url, { tries: 2 }); break; }
        catch (e) { log.warn(`${a.title.slice(0, 40)}: ${e.message.split(' — ')[0]}`); }
      }
      if (!buf) { rejected.push({ title: a.title, reason: 'download failed' }); continue; }
      fs.writeFileSync(file, buf);
    }
    a.local = file;
    a.cutout = 'torn';
    downloaded.push(a);
    log.info(`${downloaded.length}. ${a.title.slice(0, 48)}  [${a.license}]`);
  }
  if (!downloaded.length) throw new Error('every candidate image failed to download');

  const out = {
    slug, fetchedAt: new Date().toISOString(),
    allowlist: ALLOWED.map((a) => a.id),
    chosen: downloaded, rejected: rejected.slice(0, 40),
  };
  writeJson(path.join(dir, '02-assets.json'), out);

  const creditsText = buildCredits(research, downloaded);
  fs.writeFileSync(path.join(dir, 'CREDITS.txt'), creditsText);
  log.ok(`→ ${path.join(dir, '02-assets.json')}`);
  log.ok(`→ ${path.join(dir, 'CREDITS.txt')}`);
  return out;
}

export function buildCredits(research, chosen) {
  const lines = [];
  lines.push('SOURCES & CREDITS');
  lines.push('');
  lines.push(`Text: ${research.source.title}, Wikipedia`);
  lines.push(`  ${research.source.url}`);
  lines.push(`  ${research.source.license}`);
  lines.push('');
  lines.push('Images:');
  chosen.forEach((a, i) => {
    lines.push(`  ${i + 1}. ${a.title}`);
    lines.push(`     ${a.author} — ${a.licenseName}`);
    lines.push(`     ${a.descriptionUrl}`);
  });
  lines.push('');
  lines.push('All images are public domain or Creative Commons (BY / BY-SA).');
  return lines.join('\n') + '\n';
}

/** Compact version for the on-screen card — the full list goes in CREDITS.txt. */
export function creditsCardText(research, chosen) {
  const lines = ['SOURCES', ''];
  lines.push(`Text: Wikipedia, "${research.source.title}" (CC BY-SA 4.0)`, '');
  chosen.forEach((a) => {
    const who = a.author.length > 40 ? a.author.slice(0, 38) + '…' : a.author;
    const what = a.title.length > 44 ? a.title.slice(0, 42) + '…' : a.title;
    lines.push(`${what}`, `   ${who} · ${a.licenseName}`);
  });
  lines.push('', 'Wikimedia Commons · PD / CC BY / CC BY-SA');
  return lines.join('\n');
}

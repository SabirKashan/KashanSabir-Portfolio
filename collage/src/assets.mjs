import fs from 'node:fs';
import path from 'node:path';
import { fetchJson, fetchBuffer, writeJson, readJson, runDir, ensureDir, exists, log } from './util.mjs';
import { parseScript } from './script.mjs';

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

/* Commons hangs tracking parameters off imageinfo URLs; they are no help to us and the
   download is more reliable without them. */
const clean = (u) => (u ? String(u).split('?')[0] : u);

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

  /* The script names its own subjects. A topic that spans eras ("Grand Trunk Road": Ashoka,
     Sher Shah Suri, caravanserais) gets nothing but modern photographs if we only ever search
     the article title, so the script's **bold** keywords become searches of their own. */
  let scriptTerms = [], exclude = [];
  try {
    const { phrases, meta } = parseScript(slug);
    scriptTerms = [...new Set(phrases.flatMap((ph) =>
      [...ph.text.matchAll(/\*\*(.+?)\*\*/g)].map((m) => m[1].trim())))]
      .filter((k) => {
        if (!/[a-z]/i.test(k) || /^\d/.test(k)) return false;
        const words = k.split(/\s+/);
        if (words.length > 4) return false;
        // A name finds pictures; an abstraction finds noise. "Sher Shah Suri" and
        // "caravanserais" are subjects, "four countries" and "a thousand pounds" are not.
        // "This road" and "The Mughals" start with a capital but name nothing searchable
        const STOP = /^(this|that|these|those|the|a|an|its|his|her|their|today|now|one|two|four|ten)$/i;
        const named = words.some((w, i) => /^[A-Z]/.test(w) && !(i === 0 && STOP.test(w)));
        const rareWord = words.length === 1 && k.length >= 8;
        const mostlyLetters = k.replace(/[^A-Za-z]/g, '').length >= Math.max(5, k.length * 0.6);
        return (named || rareWord) && mostlyLetters && !STOP.test(words[0] || '');
      });
    if (meta.exclude) exclude = String(meta.exclude).split(';');
    if (meta.terms) scriptTerms.push(...String(meta.terms).split(';').map((t) => t.trim()).filter(Boolean));
  } catch { /* assets can run before a script exists */ }

  if (flags.exclude) exclude.push(...String(flags.exclude).split(';'));
  exclude = exclude.map((e) => e.trim().toLowerCase()).filter(Boolean);

  const terms = [...new Set([
    research.source.title, research.topic,
    ...(flags.terms ? String(flags.terms).split(';').map((t) => t.trim()) : []),
    ...scriptTerms,
  ])].filter(Boolean);

  log.step(`Photos for "${research.source.title}" — searching Commons`);
  if (scriptTerms.length) log.info(`from the script: ${scriptTerms.join(', ')}`);
  if (exclude.length) log.info(`excluding titles containing: ${exclude.join(', ')}`);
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
      const low = title.toLowerCase();
      const bad = exclude.find((e) => low.includes(e));
      if (bad) { rejected.push({ title, reason: `excluded ("${bad}")` }); continue; }

      const lic = classifyLicense(ii.extmetadata);
      if (!lic.ok) { rejected.push({ title, reason: lic.reason }); continue; }

      const author = stripHtml(ii.extmetadata?.Artist?.value) || 'Unknown author';
      seen.set(p.title, {
        title, pageid: p.pageid,
        descriptionUrl: ii.descriptionurl,
        sourceUrl: clean(ii.thumburl) || clean(ii.url),
        fullUrl: clean(ii.url),
        width: ii.thumbwidth || ii.width, height: ii.thumbheight || ii.height,
        mime: ii.mime,
        author,
        credit: stripHtml(ii.extmetadata?.Credit?.value) || null,
        license: lic.id, licenseName: lic.name, licenseUrl: lic.url,
        attributionRequired: lic.attributionRequired,
        matchedTerm: term,
      });
    }
  }

  const all = [...seen.values()];
  log.ok(`${all.length} usable candidates, ${rejected.length} rejected on licence/quality`);
  for (const r of rejected.slice(0, 5)) log.info(`rejected: ${r.title.slice(0, 54)} — ${r.reason}`);
  if (!all.length) throw new Error('No freely-licensed images found. Try --terms "alt term;another"');

  // prefer images whose filename echoes the term that found them, then the largest
  const score = (a) => {
    const t = a.title.toLowerCase();
    const key = a.matchedTerm.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
    return key.reduce((n, w) => n + (t.includes(w) ? 2 : 0), 0) + Math.min(3, a.width / 900);
  };

  /* Take the best of each term in turn. Sorting the whole pool by score hands every slot to
     whichever subject Commons happens to cover best, which is how a film about 2,500 years
     ends up as six photographs of the same stretch of modern tarmac. */
  const byTerm = new Map();
  for (const a of all) {
    if (!byTerm.has(a.matchedTerm)) byTerm.set(a.matchedTerm, []);
    byTerm.get(a.matchedTerm).push(a);
  }
  for (const list of byTerm.values()) list.sort((x, y) => score(y) - score(x));
  const chosen = [];
  for (let round = 0; chosen.length < want && round < 20; round++) {
    let added = false;
    for (const list of byTerm.values()) {
      if (chosen.length >= want) break;
      const pick = list[round];
      if (pick) { chosen.push(pick); added = true; }
    }
    if (!added) break;
  }

  const rawDir = ensureDir(path.join(dir, 'assets', 'raw'));
  const downloaded = [];
  let i = 0;
  for (const a of chosen) {
    i++;
    const ext = a.mime === 'image/png' ? 'png' : a.mime === 'image/webp' ? 'webp' : 'jpg';
    const stem = a.title.replace(/[^\w.-]+/g, '_').slice(0, 48);
    const file = path.join(rawDir, `${String(i).padStart(2, '0')}-${stem}.${ext}`);

    // An earlier run may already hold this image under a different number: reuse it rather
    // than ask a rate-limiting host for bytes we have.
    const already = exists(file) ? file
      : (fs.existsSync(rawDir) ? fs.readdirSync(rawDir).find((f) => f.replace(/^\d+-/, '') === `${stem}.${ext}`) : null);
    if (already && already !== file) {
      fs.renameSync(path.join(rawDir, already), file);
      log.info(`reused ${a.title.slice(0, 44)}`);
    } else if (!exists(file)) {
      let buf = null;
      for (const url of [a.sourceUrl, a.fullUrl].filter(Boolean)) {
        try { buf = await fetchBuffer(url, { tries: 3, budgetMs: 40000 }); break; }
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

  /* An image on disk with no entry here has no recorded licence or author. It must never
     be reachable by a later step, so the raw directory is kept to exactly what shipped. */
  const keep = new Set(downloaded.map((a) => path.basename(a.local)));
  for (const f of fs.readdirSync(rawDir)) {
    if (keep.has(f)) continue;
    fs.rmSync(path.join(rawDir, f), { force: true });
    log.info(`removed unattributed leftover: ${f.slice(0, 50)}`);
  }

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

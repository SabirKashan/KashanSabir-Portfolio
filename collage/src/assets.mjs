import fs from 'node:fs';
import path from 'node:path';
import { fetchJson, fetchBuffer, writeJson, readJson, runDir, ensureDir, exists, log } from './util.mjs';
import { parseScript } from './script.mjs';
import { fileURLToPath } from 'node:url';

const PLACES = JSON.parse(fs.readFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'places.json'), 'utf8'));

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
  // An overloaded Commons answers HTTP 200 with an error body. Without this check every
  // term reads as "no free images" and the run quietly ships with nothing.
  let d;
  for (let attempt = 0; attempt < 5; attempt++) {
    d = await fetchJson(url);
    if (!d?.error) break;
    await new Promise((r) => setTimeout(r, 5000 * (attempt + 1)));
  }
  if (d?.error) log.warn(`commons search "${term}": ${d.error.code || 'error'}`);
  return d?.query?.pages ?? [];
}

/* Subjects that are rarely what an explainer wants, scored down rather than refused:
   a film about a war or a crash genuinely needs them, and only the topic can say. */
const OFF_TONE = /\b(accident|crash|collision|wreck(ed|age)?|derail|protest|riot|funeral|corpse|casualt(y|ies)|militar(y|ies)|soldier|troops?|army|navy|marine|usmc|nato|isaf|patrol|convoy|weapon|rifle|tank|artiller(y|ies)|bomb|airstrike|checkpoint)\b/i;
/* Archive dumps and camera roll names: possibly fine pictures, but nothing in the title
   says what is in them, so they cannot be matched to a phrase with any confidence. */
const OPAQUE_TITLE = /^[A-Z]{2,6}[-_ ]?\d|\b[A-Z]{2,}[-_][A-Z0-9]{4,}\b|^(DSC|IMG|P\d{6,}|PICT)/i;

const BAD_TITLE = /\b(map|diagram|logo|flag|coat of arms|signature|stamp|banknote|coin|chart|graph|icon|seal)\b/i;


/**
 * Which countries a topic actually spans.
 *
 * A road that crosses four countries should not be illustrated with photographs of one of
 * them. Commons will not do this for you: searching "Grand Trunk Road Afghanistan" returns
 * the same Indian photographs as "Grand Trunk Road", because the search ignores a word the
 * file titles never contain. So the countries have to be found in the text and searched
 * for in their own right.
 */
export function countriesIn(text) {
  const hay = ' ' + String(text || '').replace(/\s+/g, ' ') + ' ';
  const found = new Map();
  const note = (name, at) => {
    if (at < 0) return;
    if (!found.has(name) || at < found.get(name)) found.set(name, at);
  };
  for (const [alias, name] of Object.entries(PLACES.aliases || {})) {
    const i = hay.search(new RegExp(`\\b${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`));
    note(name, i);
  }
  for (const [name, demonym] of Object.entries(PLACES.countries)) {
    let i = hay.search(new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i'));
    if (i < 0 && demonym && demonym !== name) {
      i = hay.search(new RegExp(`\\b${demonym}s?\\b`, 'i'));
    }
    note(name, i);
  }
  // in the order the text introduces them, which usually follows the subject itself
  return [...found.entries()].sort((a, b) => a[1] - b[1]).map(([name]) => name);
}

/**
 * Place names the article ties to each country.
 *
 * "<country> <noun>" is a poor search on its own: for the Grand Trunk Road it returns
 * roads in Balochistan, Sindh and Madhya Pradesh, which are the right countries and the
 * wrong places — the road goes nowhere near them. The article names the route's own towns,
 * so take the capitalised names it mentions in the same sentence as each country and
 * search for those instead.
 */
export function placesByCountry(text, countries) {
  const hay = String(text || '');
  const out = new Map(countries.map((c) => [c, []]));
  const countrySet = new Set(Object.keys(PLACES.countries).map((c) => c.toLowerCase()));
  // words that start a sentence or head a title are capitalised without naming anywhere
  const NOT_A_PLACE = /^(the|a|an|it|its|this|that|for|from|west|east|north|south|at|in|on|by|and|or|but|he|she|they|his|her|their|one|two|during|after|before|under|over|when|while|although|today|now|most|many|some|several|modern|ancient|early|late|first|second|third|km|mi|bc|bce|ad|ce)$/i;

  /* Where each country is spoken of. A place belongs to whichever country is named
     nearest to it: one long sentence can list every country on a route, so sentences are
     too coarse to tell Teknaf from Kabul. */
  const marks = [];
  for (const c of countries) {
    const re = new RegExp(`\\b${c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi');
    let m;
    while ((m = re.exec(hay))) marks.push({ country: c, at: m.index });
  }
  if (!marks.length) return out;

  const nameRe = /\b[A-Z][a-z]{2,}(?:[ -][A-Z][a-z]{2,})?\b/g;
  let m;
  while ((m = nameRe.exec(hay))) {
    const name = m[0].trim();
    // a continent or region is the right part of the world and the wrong search
    if (NOT_A_PLACE.test(name) || countrySet.has(name.toLowerCase())) continue;
    if (/\b(Asia|Africa|Europe|America|Oceania|Antarctica|Subcontinent)\b/i.test(name)) continue;
    let best = null, bestD = Infinity;
    for (const k of marks) {
      const d = Math.abs(k.at - m.index);
      if (d < bestD) { bestD = d; best = k.country; }
    }
    // beyond a couple of clauses away the association is guesswork, so drop it
    if (!best || bestD > 120) continue;
    const list = out.get(best);
    if (list && !list.includes(name)) list.push(name);
  }
  return out;
}

/*
 * Nouns that name a thing in the world but also mean something else entirely in English.
 * "Khyber Pass" + "United Kingdom" became "United Kingdom pass", which found a licence
 * plate, a 1970 airline boarding pass and a wildfire. A noun this ambiguous cannot carry a
 * country search: better to search the country alone than to search for a pun.
 */
const AMBIGUOUS_NOUN = new Set(['pass', 'gate', 'line', 'point', 'house', 'spring', 'well',
  'court', 'bank', 'mount', 'park', 'square', 'cross', 'bridge', 'range', 'mall', 'march',
  'fair', 'rock', 'block', 'wall', 'yard', 'post', 'camp', 'base', 'works', 'mill']);

/** The thing the topic *is* — "road" from "Grand Trunk Road" — for country searches. */
export function topicNoun(title) {
  const words = String(title).trim().split(/\s+/).filter(Boolean);
  const last = words[words.length - 1] || '';
  const noun = last.replace(/[^A-Za-z]/g, '').toLowerCase();
  return AMBIGUOUS_NOUN.has(noun) ? '' : noun;
}

/**
 * National flags, from Commons, with their licence recorded like any other image.
 *
 * Flags are drawn, not photographed, so they are fetched by exact file name rather than
 * searched for, and they are kept apart from the photographs so the composer can place
 * them deliberately rather than have one turn up as a scenery shot.
 */
export async function fetchFlags(countries, rawDir) {
  if (!countries.length) return [];
  const files = countries.map((c) => (PLACES.flagFile && PLACES.flagFile[c]) || `Flag of ${c}.svg`);
  const u = new URL(API);
  u.search = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2',
    titles: files.map((f) => 'File:' + f).join('|'),
    prop: 'imageinfo', iiprop: 'url|mime|size|extmetadata', iiurlwidth: '900',
  }).toString();

  let pages = [];
  try { pages = (await fetchJson(u.toString())).query?.pages || []; }
  catch (e) { log.warn(`flags: ${e.message}`); return []; }

  const byFile = new Map(pages.map((p) => [String(p.title).replace(/^File:/, ''), p]));
  const out = [];
  const dir = ensureDir(path.join(rawDir, 'flags'));
  for (let i = 0; i < countries.length; i++) {
    const country = countries[i];
    const p = byFile.get(files[i]);
    const ii = p?.imageinfo?.[0];
    if (!ii) { log.warn(`no flag file on Commons for ${country} (${files[i]})`); continue; }
    const lic = classifyLicense(ii.extmetadata);
    if (!lic.ok) { log.warn(`flag of ${country} rejected: ${lic.reason}`); continue; }

    const file = path.join(dir, `${country.replace(/\s+/g, '_')}.png`);
    if (!exists(file)) {
      let buf = null;
      try { buf = await fetchBuffer(ii.thumburl, { tries: 3, budgetMs: 20000 }); }
      catch (e) { log.warn(`flag of ${country}: ${e.message.split(' — ')[0]}`); }
      if (!buf) continue;
      fs.writeFileSync(file, buf);
    }
    out.push({
      country, title: files[i], local: file,
      descriptionUrl: ii.descriptionurl,
      author: stripHtml(ii.extmetadata?.Artist?.value) || 'Unknown author',
      license: lic.id, licenseName: lic.name, licenseUrl: lic.url,
      attributionRequired: lic.attributionRequired,
      width: ii.thumbwidth, height: ii.thumbheight,
    });
    log.info(`flag: ${country}  [${lic.id}]`);
  }
  return out;
}

export async function assets(slug, flags = {}) {
  if (!slug) throw new Error('Usage: collage assets <slug>');
  const dir = runDir(slug);
  const researchFile = path.join(dir, '00-research.json');
  if (!exists(researchFile)) throw new Error(`Run research first: ${researchFile} missing`);
  const research = readJson(researchFile);

  /* How many photographs to fetch. Six was a fixed guess that left a 25-shot film reusing
     every picture two or three times, which reads as having run out of material. Ask for
     roughly one per shot instead, plus a few spares for downloads that fail. */
  let phraseCount = 0;
  try { phraseCount = parseScript(slug).phrases.length; } catch { /* no script yet */ }
  const want = Number(flags.count || (phraseCount ? Math.ceil(phraseCount * 2.5) + 3 : 8));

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

  /* Countries the subject spans, from the article's own words and the script's. Each
     becomes a search in its own right, so a four-country road is not illustrated with
     four pictures of one country. */
  let scriptText = '';
  let scriptPhrases = [];
  try {
    scriptPhrases = parseScript(slug).phrases.map((p) => p.plain);
    scriptText = scriptPhrases.join(' ');
  } catch { /* none */ }
  const countries = (flags.countries
    ? String(flags.countries).split(';').map((c) => c.trim()).filter(Boolean)
    : countriesIn(`${research.extract || ''} ${research.description || ''} ${scriptText}`)
  ).slice(0, 8);
  /* Flags make a claim the narration has to back. The article mentions every country it
     touches on — the Grand Trunk Road article names Myanmar only as the far side of a
     border — so flying its flag would say something the script never says. Take the
     flags from the script, and only fall back to the article when the script names none. */
  const scriptCountries = countriesIn(scriptText);
  const flagCountries = scriptCountries.length >= 2 ? scriptCountries : countries;
  const noun = topicNoun(research.source.title);
  const titleWords = new Set(String(research.source.title).toLowerCase().split(/\s+/));
  /* Country coverage exists for a route that crosses borders: the Grand Trunk Road runs
     through four countries and was being illustrated almost entirely from India. A single
     site is a different problem. The Khyber Pass sits on one border, and generating a term
     per country it is merely *mentioned* near — India, Greece, the United Kingdom — does
     not widen the coverage, it swamps the script's own terms in the per-term quota and
     fills the video with whatever those country names happen to match. So spread the net
     across countries only when the script is genuinely about several of them.
     `countries: on|off` in the script's frontmatter overrides the guess. */
  /* Counting the countries named anywhere in the script is too crude a test: the Khyber
     script says "Greek influence" and "the British", which is four countries by that
     measure and none of them what the video is about. A video that really spans countries
     says so in one breath — "through four countries: Afghanistan, Pakistan, India,
     Bangladesh" — so ask whether any single phrase names more than one. */
  const askedCountries = String(flags.countries || '').toLowerCase();
  const multiCountry = askedCountries === 'on' ? true
    : askedCountries === 'off' ? false
    : scriptPhrases.some((ph) => countriesIn(ph).length >= 2);
  if (!multiCountry) {
    log.info(countries.length
      ? 'single-site topic: searching the script\'s own terms, not country by country'
      : 'no countries named: searching the script\'s own terms');
  }
  const places = multiCountry
    ? placesByCountry(`${research.extract || ''} ${scriptText}`, countries)
    : new Map();
  const countryTerms = !multiCountry ? [] : countries.flatMap((c) => {
    const named = (places.get(c) || [])
      .filter((n) => !titleWords.has(n.toLowerCase()))
      .slice(0, 3)
      .map((n) => `${n} ${c}${noun && noun.length > 2 ? ' ' + noun : ''}`);
    // nothing named in that country: fall back to the country itself
    return named.length ? named : [noun && noun.length > 2 ? `${c} ${noun}` : c];
  });

  const terms = [...new Set([
    research.source.title, research.topic,
    ...(flags.terms ? String(flags.terms).split(';').map((t) => t.trim()) : []),
    ...scriptTerms,
    ...countryTerms,
  ])].filter(Boolean);

  log.step(`Photos for "${research.source.title}" — searching Commons`);
  if (scriptTerms.length) log.info(`from the script: ${scriptTerms.join(', ')}`);
  if (countries.length) log.info(`countries covered: ${countries.join(', ')}`);
  if (flagCountries.length >= 2) log.info(`flags (named in the script): ${flagCountries.join(', ')}`);
  log.info(`asking for ${want} photographs`);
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

  /* Commons answers a rare query with whatever it has, so a search for "Teknaf Bangladesh
     road" comes back with a seed orchard in Oregon. A result whose title shares no word
     with either the search that found it or the subject itself is not a picture we can
     honestly put against any claim, whatever it shows — so it goes, rather than merely
     scoring low and resurfacing when the good candidates run short. */
  const topicWords = new Set(String(research.source.title).toLowerCase()
    .split(/\s+/).filter((w) => w.length > 3));
  const relevant = (a) => {
    const t = a.title.toLowerCase();
    const key = a.matchedTerm.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
    return key.some((w) => t.includes(w)) || [...topicWords].some((w) => t.includes(w));
  };
  for (const [k, a] of [...seen]) {
    if (relevant(a)) continue;
    rejected.push({ title: a.title, reason: `title matches nothing in "${a.matchedTerm}"` });
    seen.delete(k);
  }

  const all = [...seen.values()];
  log.ok(`${all.length} usable candidates, ${rejected.length} rejected on licence/quality`);
  for (const r of rejected.slice(0, 5)) log.info(`rejected: ${r.title.slice(0, 54)} — ${r.reason}`);
  if (!all.length) throw new Error('No freely-licensed images found. Try --terms "alt term;another"');

  /* Prefer images whose filename says they are about the subject, and whose subject suits
     an explainer. Size is the last tie-break, not a reason on its own: Commons is full of
     enormous photographs of the wrong thing. */
  const titleWordSet = new Set(String(research.source.title).toLowerCase()
    .split(/\s+/).filter((w) => w.length > 3));
  const score = (a) => {
    const t = a.title.toLowerCase();
    const key = a.matchedTerm.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
    let n = key.reduce((m, w) => m + (t.includes(w) ? 2 : 0), 0);
    // echoing the topic's own name is the strongest signal that it is on subject
    for (const w of titleWordSet) if (t.includes(w)) n += 1.5;
    if (OFF_TONE.test(a.title)) n -= 6;
    if (OPAQUE_TITLE.test(a.title)) n -= 4;
    // a title with no real words in it cannot be matched to anything with confidence
    const wordy = a.title.split(/[\s,_()\-]+/).filter((w) => /[a-z]{3,}/.test(w)).length;
    if (wordy < 2) n -= 4;
    return n + Math.min(2, a.width / 1600);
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

  /* Every country the subject spans gets its share before anything takes a second helping.
     Round-robin alone only balances across *terms*, and the title and the script's own
     keywords are nearly all about whichever country Commons covers best — so without this
     the thinly covered countries lose every tie and never appear. */
  const chosen = [];
  /* A floor, so that giving every country its share never means shipping whatever single
     bad match a thin search returned. Anything below it is held back until the good
     candidates run out, and only then taken rather than leaving the film short. */
  const FLOOR = 0;
  const take = (a) => { if (a && !chosen.includes(a)) { chosen.push(a); return true; } return false; };
  const perCountry = Math.max(1, Math.floor(want / Math.max(4, countryTerms.length * 2)));
  for (const term of countryTerms) {
    const list = (byTerm.get(term) || []).filter((a) => score(a) >= FLOOR);
    let n = 0;
    for (const a of list) { if (n >= perCountry || chosen.length >= want) break; if (take(a)) n++; }
    if (!n) log.info(`nothing well-matched for "${term}"`);
  }

  for (const floor of [FLOOR, -Infinity]) {
    for (let round = 0; chosen.length < want && round < 30; round++) {
      let added = false;
      for (const list of byTerm.values()) {
        if (chosen.length >= want) break;
        const a = list[round];
        if (a && score(a) >= floor && take(a)) added = true;
      }
      if (!added) break;
    }
    if (chosen.length >= want) break;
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

  /* Flags belong to a video about several countries. A single site that merely borders one
     does not want a row of them. */
  const flagSet = flags.flags === 'off' || !multiCountry || flagCountries.length < 2
    ? []
    : await fetchFlags(flagCountries, rawDir);

  const out = {
    slug, fetchedAt: new Date().toISOString(),
    allowlist: ALLOWED.map((a) => a.id),
    countries,
    chosen: downloaded, flags: flagSet, rejected: rejected.slice(0, 40),
  };
  writeJson(path.join(dir, '02-assets.json'), out);

  /* An image on disk with no entry here has no recorded licence or author. It must never
     be reachable by a later step, so the raw directory is kept to exactly what shipped. */
  const keep = new Set(downloaded.map((a) => path.basename(a.local)));
  const flagKeep = new Set(flagSet.map((f) => path.basename(f.local)));
  const flagDir = path.join(rawDir, 'flags');
  if (exists(flagDir)) {
    for (const f of fs.readdirSync(flagDir)) {
      if (flagKeep.has(f)) continue;
      fs.rmSync(path.join(flagDir, f), { force: true });
      log.info(`removed unattributed leftover flag: ${f}`);
    }
  }
  for (const f of fs.readdirSync(rawDir)) {
    if (f === 'flags' || keep.has(f)) continue;
    fs.rmSync(path.join(rawDir, f), { force: true });
    log.info(`removed unattributed leftover: ${f.slice(0, 50)}`);
  }

  const creditsText = buildCredits(research, downloaded, flagSet);
  fs.writeFileSync(path.join(dir, 'CREDITS.txt'), creditsText);
  log.ok(`→ ${path.join(dir, '02-assets.json')}`);
  log.ok(`→ ${path.join(dir, 'CREDITS.txt')}`);
  return out;
}

export function buildCredits(research, chosen, flagSet = []) {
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
  if (flagSet.length) {
    lines.push('');
    lines.push('Flags:');
    flagSet.forEach((f) => {
      lines.push(`  ${f.country} — ${f.title}`);
      lines.push(`     ${f.author} — ${f.licenseName}`);
      lines.push(`     ${f.descriptionUrl}`);
    });
  }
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

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const COLLAGE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ROOT = path.resolve(COLLAGE_DIR, '..');
export const RUNS = path.join(ROOT, 'runs');
export const RENDERS = path.join(ROOT, 'renders');

/* Wikimedia asks automated clients to identify themselves. Generic tool identity only —
   never the user's name or email. */
export const UA =
  'CollageVideoBot/0.1 (open-source educational video tool; +https://github.com/SabirKashan/KashanSabir-Portfolio)';

export const FPS = 30;

export function loadTokens() {
  return JSON.parse(fs.readFileSync(path.join(COLLAGE_DIR, 'style.tokens.json'), 'utf8'));
}

export function slugify(s) {
  return String(s)
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'untitled';
}

export function runDir(slug) { return path.join(RUNS, slug); }

/**
 * Path of a run artifact, per variant.
 *
 * One topic can have several voiceovers — an English one and an Urdu one, say — and they
 * must not overwrite each other's audio, timings or scene graph. A variant suffixes the
 * stem: artifact('gt-road', '03-voice.wav', 'ur') → runs/gt-road/03-voice.ur.wav.
 * No variant means the plain name, so existing runs keep their files.
 */
export function artifact(slug, name, variant) {
  if (!variant) return path.join(runDir(slug), name);
  const ext = path.extname(name);
  return path.join(runDir(slug), `${name.slice(0, name.length - ext.length)}.${variant}${ext}`);
}

/** Variant names become file names and MP4 names, so keep them to something harmless. */
export function checkVariant(v) {
  if (v == null || v === '') return '';
  const s = String(v);
  if (!/^[a-z0-9][a-z0-9-]{0,15}$/.test(s)) {
    throw new Error(`--variant must be 1-16 lowercase letters, digits or hyphens (got "${s}")`);
  }
  return s;
}

export function ensureDir(p) { fs.mkdirSync(p, { recursive: true }); return p; }

export function writeJson(file, obj) {
  ensureDir(path.dirname(file));
  fs.writeFileSync(file, JSON.stringify(obj, null, 2) + '\n');
  return file;
}

export function readJson(file) { return JSON.parse(fs.readFileSync(file, 'utf8')); }

export function exists(p) { try { fs.accessSync(p); return true; } catch { return false; } }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* Wikimedia rate-limits by IP and we may share one. Serialise requests per host behind a
   minimum gap so a run stays polite instead of racing into 429s. */
const MIN_GAP_MS = { 'en.wikipedia.org': 1100, 'commons.wikimedia.org': 1100, 'upload.wikimedia.org': 800, 'thumb.wikimedia.org': 800 };
const lastHit = new Map();
const chains = new Map();

function politely(host, fn) {
  const gap = MIN_GAP_MS[host] ?? 0;
  if (!gap) return fn();
  const prev = chains.get(host) ?? Promise.resolve();
  const next = prev.then(async () => {
    const wait = gap - (Date.now() - (lastHit.get(host) ?? 0));
    if (wait > 0) await sleep(wait);
    try { return await fn(); } finally { lastHit.set(host, Date.now()); }
  });
  // keep the chain alive even if this link rejects
  chains.set(host, next.then(() => {}, () => {}));
  return next;
}

/** fetch with a descriptive UA, Retry-After support and backoff on 429/5xx. */
/**
 * budgetMs caps the WHOLE attempt, retries included. Without it a host that answers 429
 * with a long Retry-After can hold one download for minutes — tries x Retry-After, twice
 * over if there is a fallback URL — and a run that should skip one image stalls instead.
 */
export async function fetchRetry(url, { tries = 6, timeoutMs = 45000, budgetMs = 0, headers = {} } = {}) {
  const host = new URL(url).host;
  const deadline = budgetMs ? Date.now() + budgetMs : 0;
  let lastErr;
  for (let i = 0; i < tries; i++) {
    if (deadline && Date.now() >= deadline) break;
    let retryAfterMs = 0;
    try {
      return await politely(host, async () => {
        const ac = new AbortController();
        const timer = setTimeout(() => ac.abort(), timeoutMs);
        try {
          const res = await fetch(url, {
            signal: ac.signal,
            headers: { 'User-Agent': UA, 'Accept-Encoding': 'gzip', ...headers },
          });
          if (res.status === 429 || res.status >= 500) {
            const ra = Number(res.headers.get('retry-after'));
            retryAfterMs = Number.isFinite(ra) && ra > 0 ? Math.min(ra * 1000 + 500, 60000) : 0;
            throw new Error(`HTTP ${res.status}`);
          }
          if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status} for ${url}`), { fatal: true });
          return res;
        } finally { clearTimeout(timer); }
      });
    } catch (e) {
      lastErr = e;
      if (e.fatal) throw e;
      if (i >= tries - 1) break;
      const wait = retryAfterMs || 900 * 2 ** i + Math.random() * 500;
      if (deadline && Date.now() + wait >= deadline) break;   // no point sleeping past the budget
      await sleep(wait);
    }
  }
  throw new Error(`fetch failed after ${tries} tries: ${url} — ${lastErr?.message}`);
}

export async function fetchJson(url, opts) { return (await fetchRetry(url, opts)).json(); }

export async function fetchBuffer(url, opts) {
  return Buffer.from(await (await fetchRetry(url, opts)).arrayBuffer());
}

export const log = {
  step: (m) => console.log(`\x1b[1m\x1b[36m▸ ${m}\x1b[0m`),
  ok:   (m) => console.log(`  \x1b[32m✓\x1b[0m ${m}`),
  warn: (m) => console.log(`  \x1b[33m!\x1b[0m ${m}`),
  err:  (m) => console.error(`  \x1b[31m✗\x1b[0m ${m}`),
  info: (m) => console.log(`    ${m}`),
};

/** Deterministic PRNG, mirrored byte-for-byte in stage/engine.js so Node and the page agree. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashStr(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/**
 * Syllable-ish weighting — better than character count for spreading time across words.
 *
 * Digits are counted apart from letters. Stripping them, as a letters-only rule does,
 * scores "3,655" as one syllable when a narrator says eight ("three thousand six hundred
 * and fifty-five"), and a phrase full of numbers then gets a fraction of the time it
 * really takes. 1.6 syllables a digit is about right across years, counts and ordinals.
 */
export function weight(word) {
  const digits = (String(word).match(/\d/g) || []).length;
  const w = String(word).toLowerCase().replace(/[^a-z]/g, '');
  let n = 0;
  if (w) {
    const groups = w.match(/[aeiouy]+/g);
    n = groups ? groups.length : 1;
    if (/e$/.test(w) && n > 1) n--;
  }
  return Math.max(1, n + digits * 1.6);
}

/**
 * Where in a phrase a given word is spoken, as a fraction of the phrase.
 *
 * Captions follow the audio, but a label naming a person or a date has no timing of its
 * own — and dropping it at some even beat of the shot puts the word ASHOKA on screen a
 * second and a half after the narrator said it, which reads as a mistake rather than as
 * emphasis. Speech time runs roughly with syllables, so the syllables before the word
 * divided by the syllables in the phrase says when it is reached.
 *
 * Returns { start, end } as fractions in [0, 1], or null when the word is not in the text.
 */
export function wordSpanInPhrase(phrase, word) {
  const words = String(phrase || '').split(/\s+/).filter(Boolean);
  if (!words.length || !word) return null;
  const bare = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '');
  const target = String(word).split(/\s+/).filter(Boolean).map(bare).filter(Boolean);
  if (!target.length) return null;

  const w = words.map(weight);
  const total = w.reduce((a, b) => a + b, 0) || 1;
  for (let i = 0; i + target.length <= words.length; i++) {
    let hit = true;
    for (let k = 0; k < target.length; k++) {
      if (bare(words[i + k]) !== target[k]) { hit = false; break; }
    }
    if (!hit) continue;
    const before = w.slice(0, i).reduce((a, b) => a + b, 0);
    const during = w.slice(i, i + target.length).reduce((a, b) => a + b, 0);
    return { start: before / total, end: (before + during) / total };
  }
  return null;
}

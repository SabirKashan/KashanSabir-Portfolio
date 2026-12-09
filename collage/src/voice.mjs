import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { runDir, ensureDir, writeJson, exists, log, COLLAGE_DIR, UA } from './util.mjs';
import { parseScript } from './script.mjs';
import { pythonBin, modelPaths } from './doctor.mjs';

const run = promisify(execFile);

/* Canonical kokoro-onnx model files. ~330 MB total, fetched once and cached. */
const MODEL_URLS = {
  'kokoro-v1.0.onnx': 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx',
  'voices-v1.0.bin':  'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin',
};

export async function ensureKokoroModel() {
  const { dir, model, voices } = modelPaths();
  if (exists(model) && exists(voices)) return { model, voices };
  ensureDir(dir);
  log.step('Downloading Kokoro voice model (one time, ~330 MB)');
  for (const [name, url] of Object.entries(MODEL_URLS)) {
    const dest = path.join(dir, name);
    if (exists(dest) && fs.statSync(dest).size > 1e6) { log.ok(`${name} already present`); continue; }
    await downloadLarge(url, dest, name);
    log.ok(`${name} (${(fs.statSync(dest).size / 2 ** 20).toFixed(0)} MB)`);
  }
  return { model, voices };
}

/**
 * Large binary download via curl.
 *
 * Node's built-in fetch trips an internal undici assertion when a long-running body ends
 * through an HTTPS proxy, and it cannot resume. curl handles both, and ships with
 * Windows 10/11 as well as macOS and Linux, so this stays portable.
 */
async function downloadLarge(url, dest, label) {
  const tmp = dest + '.part';
  const args = ['-L', '-f', '--retry', '5', '--retry-delay', '3', '--retry-connrefused',
    '-C', '-', '--connect-timeout', '30', '-A', UA, '-o', tmp, url];
  await new Promise((resolve, reject) => {
    const p = spawn('curl', [...args, '--progress-bar'], { stdio: ['ignore', 'ignore', 'inherit'] });
    p.on('error', (e) => reject(new Error(`curl unavailable (${e.message}) — download ${label} manually to ${dest}`)));
    p.on('close', (c) => (c === 0 ? resolve() : reject(new Error(`curl exited ${c} downloading ${label}`))));
  });
  if (!exists(tmp) || fs.statSync(tmp).size < 1e6) throw new Error(`${label}: download looks truncated`);
  fs.renameSync(tmp, dest);
}

async function ffprobeDuration(file) {
  const { stdout } = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration',
    '-of', 'default=noprint_wrappers=1:nokey=1', file]);
  return Number(stdout.trim());
}

/** Syllable-ish weighting — better than character count for spreading time across words. */
function weight(word) {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 1;
  const groups = w.match(/[aeiouy]+/g);
  let n = groups ? groups.length : 1;
  if (/e$/.test(w) && n > 1) n--;
  return Math.max(1, n);
}

/** Fallback timing: distribute a known duration across phrases by spoken weight. */
export function proportionalTiming(phrases, total, gap = 0.18) {
  const speech = Math.max(0.1, total - gap * Math.max(0, phrases.length - 1));
  const ws = phrases.map((p) => p.plain.split(/\s+/).reduce((n, w) => n + weight(w), 0));
  const sum = ws.reduce((a, b) => a + b, 0) || 1;
  let cursor = 0;
  return phrases.map((p, i) => {
    const dur = (ws[i] / sum) * speech;
    const row = { index: i, text: p.text, plain: p.plain, start: Number(cursor.toFixed(3)), end: Number((cursor + dur).toFixed(3)) };
    cursor += dur + gap;
    return row;
  });
}

export async function voice(slug, flags = {}) {
  if (!slug) throw new Error('Usage: collage voice <slug>');
  const dir = ensureDir(runDir(slug));
  const { meta, phrases } = parseScript(slug);
  const outWav = path.join(dir, '03-voice.wav');
  const gap = Number(flags.gap ?? 0.18);

  let timing;

  if (flags.vo) {
    // --- your own recording ---
    const src = path.resolve(String(flags.vo));
    if (!exists(src)) throw new Error(`Voiceover not found: ${src}`);
    log.step(`Using your recording: ${path.basename(src)}`);
    await run('ffmpeg', ['-y', '-i', src, '-ac', '1', '-ar', '24000', '-c:a', 'pcm_s16le', outWav]);
    const total = await ffprobeDuration(outWav);
    log.ok(`${total.toFixed(2)}s of audio`);

    const aligned = await alignBySilence(outWav, phrases, total).catch((e) => {
      log.warn(`pause alignment failed (${e.message}) — spreading phrases by syllable weight`);
      return null;
    });
    timing = aligned || proportionalTiming(phrases, total, gap);
    timing.source = aligned ? 'silence-aligned' : 'proportional';
    if (aligned) log.ok(`aligned to ${phrases.length - 1} pauses in your recording`);
  } else {
    // --- generated voiceover, one phrase at a time ---
    const { model, voices } = await ensureKokoroModel();
    const py = pythonBin();
    const phraseFile = path.join(dir, '.phrases.json');
    /* Which language is spoken. Urdu needs both halves switched together: the Urdu text
       AND a voice that can say it, which means one of Kokoro's Hindi voices. */
    const lang = String(flags.lang || meta.lang || 'en-us');
    const urdu = lang === 'ur';
    if (urdu && !phrases.every((p) => p.plainUr))
      throw new Error('--lang ur needs a "# Script (Urdu)" section in 01-script.md');
    const voice = String(flags.voice || (urdu ? meta.voice_ur || 'hf_beta' : meta.voice) || 'af_heart');
    if (urdu && !/^h[fm]_/.test(voice))
      log.warn(`voice "${voice}" is not one of Kokoro's Hindi voices (hf_*/hm_*) — Urdu may not come out right`);

    fs.writeFileSync(phraseFile, JSON.stringify(phrases.map((p) => (urdu ? p.plainUr : p.plain))));
    const partsDir = ensureDir(path.join(dir, 'voice-parts'));

    log.step(`Kokoro TTS — ${phrases.length} phrases, voice ${voice}, language ${lang}`);
    const args = [path.join(COLLAGE_DIR, 'py', 'tts_kokoro.py'),
      '--phrases', phraseFile, '--outdir', partsDir, '--out', outWav,
      '--voice', voice, '--lang', lang,
      '--speed', String(flags.speed || 1.0), '--gap', String(gap),
      '--model', model, '--voices', voices];
    const res = await new Promise((resolve, reject) => {
      const p = spawn(py, args, { stdio: ['ignore', 'pipe', 'pipe'] });
      let out = '', err = '';
      p.stdout.on('data', (d) => (out += d));
      p.stderr.on('data', (d) => (err += d));
      p.on('error', reject);
      p.on('close', (c) => (c === 0 ? resolve(out) : reject(new Error(err.slice(-900) || `python exited ${c}`))));
    });
    const json = JSON.parse(res.trim().split('\n').pop());
    if (!json.ok) throw new Error(json.error);
    fs.rmSync(phraseFile, { force: true });

    timing = json.phrases.map((p, i) => ({
      index: i, text: phrases[i].text, plain: phrases[i].plain,
      start: p.start, end: p.end,
    }));
    timing.source = 'kokoro-chunked';
    log.ok(`${json.total.toFixed(2)}s of speech at ${json.sampleRate} Hz`);
  }

  const total = await ffprobeDuration(outWav);
  const out = {
    slug, source: timing.source, gap, audio: outWav,
    duration: Number(total.toFixed(3)),
    phrases: Array.from(timing),
  };
  writeJson(path.join(dir, '04-timing.json'), out);
  log.ok(`→ ${outWav}`);
  log.ok(`→ ${path.join(dir, '04-timing.json')}  (${out.phrases.length} phrases, ${out.duration.toFixed(2)}s)`);
  for (const p of out.phrases) log.info(`${p.start.toFixed(2)}–${p.end.toFixed(2)}s  ${p.plain.slice(0, 54)}`);
  return out;
}

/**
 * Align a supplied recording to the known script.
 *
 * No speech recognition: we already know every word, so the only unknown is where the
 * phrase boundaries fall. Narrators pause between phrases, so ffmpeg's silencedetect gives
 * the candidates, and dynamic programming picks the N-1 pauses that best match the
 * durations the script predicts. Needs nothing but ffmpeg — native on Windows ARM64.
 */
export async function alignBySilence(wav, phrases, total, opts = {}) {
  const noise = opts.noise || '-32dB';
  const minSil = opts.minSilence || 0.12;
  let stderr = '';
  try {
    await run('ffmpeg', ['-i', wav, '-af', `silencedetect=noise=${noise}:d=${minSil}`, '-f', 'null', '-'],
      { maxBuffer: 1 << 24 });
  } catch (e) { stderr = e.stderr || ''; }
  if (!stderr) { try { const r = await run('ffmpeg', ['-i', wav, '-af', `silencedetect=noise=${noise}:d=${minSil}`, '-f', 'null', '-'], { maxBuffer: 1 << 24 }); stderr = r.stderr; } catch (e) { stderr = e.stderr || ''; } }

  const sil = [];
  const re = /silence_start:\s*([\d.]+)[\s\S]*?silence_end:\s*([\d.]+)/g;
  let m;
  while ((m = re.exec(stderr))) sil.push({ start: Number(m[1]), end: Number(m[2]) });
  // a pause only counts as a boundary if it sits inside the audio, not at either edge
  const cands = sil
    .filter((s) => s.start > 0.15 && s.end < total - 0.15)
    .map((s) => ({ t: (s.start + s.end) / 2, len: s.end - s.start }));

  const need = phrases.length - 1;
  if (cands.length < need)
    throw new Error(`found ${cands.length} pauses but need ${need}`);

  // expected cumulative fraction after each phrase, by syllable weight
  const ws = phrases.map((p) => p.plain.split(/\s+/).reduce((n, w) => n + weight(w), 0));
  const sum = ws.reduce((a, b) => a + b, 0) || 1;
  const expected = [];
  let acc = 0;
  for (let i = 0; i < need; i++) { acc += ws[i]; expected.push((acc / sum) * total); }

  // DP: choose `need` candidates in order, minimising squared error against expectation,
  // with a small bonus for longer pauses (a real phrase break is usually a longer one).
  const C = cands.length;
  const INF = Infinity;
  const cost = Array.from({ length: need }, () => new Float64Array(C).fill(INF));
  const back = Array.from({ length: need }, () => new Int32Array(C).fill(-1));
  const maxLen = Math.max(...cands.map((c) => c.len));
  const score = (i, j) => Math.pow(cands[j].t - expected[i], 2) - 0.6 * (cands[j].len / maxLen) * Math.pow(total * 0.05, 2);

  for (let j = 0; j < C; j++) cost[0][j] = score(0, j);
  for (let i = 1; i < need; i++)
    for (let j = i; j < C; j++) {
      let best = INF, bk = -1;
      for (let k = i - 1; k < j; k++) if (cost[i - 1][k] < best) { best = cost[i - 1][k]; bk = k; }
      if (bk >= 0) { cost[i][j] = best + score(i, j); back[i][j] = bk; }
    }

  let last = -1, bestCost = INF;
  for (let j = need - 1; j < C; j++) if (cost[need - 1][j] < bestCost) { bestCost = cost[need - 1][j]; last = j; }
  if (last < 0) throw new Error('no consistent set of pauses');

  const picked = new Array(need);
  for (let i = need - 1; i >= 0; i--) { picked[i] = cands[last].t; last = back[i][last]; }

  const bounds = [0, ...picked, total];
  return phrases.map((p, i) => ({
    index: i, text: p.text, plain: p.plain,
    start: Number(bounds[i].toFixed(3)), end: Number(bounds[i + 1].toFixed(3)),
  }));
}

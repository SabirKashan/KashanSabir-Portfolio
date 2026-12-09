import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { runDir, ensureDir, writeJson, exists, log, COLLAGE_DIR, UA, artifact, checkVariant } from './util.mjs';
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

/**
 * Syllable-ish weighting — better than character count for spreading time across words.
 *
 * Digits are counted apart from letters. Stripping them, as a letters-only rule does,
 * scores "3,655" as one syllable when a narrator says eight ("three thousand six hundred
 * and fifty-five"), and a phrase full of numbers then gets a fraction of the time it
 * really takes. 1.6 syllables a digit is about right across years, counts and ordinals.
 */
function weight(word) {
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
  const variant = checkVariant(flags.variant);
  const outWav = artifact(slug, '03-voice.wav', variant);
  const gap = Number(flags.gap ?? 0.18);

  let timing;

  if (flags.voDir) {
    // --- your own recording, one clip per phrase: timings are exact, nothing is guessed ---
    timing = await voiceFromClips(String(flags.voDir), phrases, outWav, gap);
  } else if (flags.vo) {
    // --- your own recording, one file: the phrase boundaries have to be found ---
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
    if (aligned) {
      const d = aligned.detector;
      log.ok(`aligned to ${phrases.length - 1} pauses in your recording` +
        (d ? ` (silence below ${d.noise} for ${d.minSil}s)` : ''));
      noteOnAlignmentLimits(aligned);
    }
  } else {
    // --- generated voiceover, one phrase at a time ---
    const { model, voices } = await ensureKokoroModel();
    const py = pythonBin();
    const phraseFile = artifact(slug, '.phrases.json', variant);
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
    const partsDir = ensureDir(path.join(dir, variant ? `voice-parts.${variant}` : 'voice-parts'));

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
      // what was actually said, which is not the English line when --lang ur
      ...(urdu ? { spoken: phrases[i].plainUr } : {}),
      start: p.start, end: p.end,
    }));
    timing.source = 'kokoro-chunked';
    log.ok(`${json.total.toFixed(2)}s of speech at ${json.sampleRate} Hz`);
  }

  const total = await ffprobeDuration(outWav);
  const out = {
    slug, variant, source: timing.source, gap, audio: outWav,
    duration: Number(total.toFixed(3)),
    phrases: Array.from(timing),
  };
  const timingFile = artifact(slug, '04-timing.json', variant);
  writeJson(timingFile, out);
  log.ok(`→ ${outWav}`);
  log.ok(`→ ${timingFile}  (${out.phrases.length} phrases, ${out.duration.toFixed(2)}s)`);
  for (const p of out.phrases) log.info(`${p.start.toFixed(2)}–${p.end.toFixed(2)}s  ${(p.spoken || p.plain).slice(0, 54)}`);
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
/**
 * Your own voice, recorded one clip per phrase.
 *
 * The single-file path has to *infer* where each phrase ends, and it can only be as good
 * as the pauses you left. Recording a clip per phrase removes the guess entirely: the
 * boundaries are the file lengths, exactly as they are for the generated voiceover. Give
 * a folder of clips named so they sort into script order (01.wav, 02.wav, ...), one per
 * phrase. Any format ffmpeg reads will do.
 */
async function voiceFromClips(dirPath, phrases, outWav, gap) {
  const dir = path.resolve(dirPath);
  if (!exists(dir) || !fs.statSync(dir).isDirectory())
    throw new Error(`--vo-dir is not a folder: ${dir}`);
  const clips = fs.readdirSync(dir)
    .filter((f) => /\.(wav|mp3|m4a|aac|flac|ogg|opus|wma)$/i.test(f))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  if (clips.length !== phrases.length) {
    throw new Error(
      `${dir} has ${clips.length} audio clip(s) but the script has ${phrases.length} phrases.\n` +
      `  One clip per phrase, named so they sort in order (01.wav, 02.wav, ...).\n` +
      `  Found: ${clips.slice(0, 6).join(', ')}${clips.length > 6 ? ', ...' : ''}`);
  }
  log.step(`Using your clips: ${clips.length} files from ${path.basename(dir)}`);

  /* Normalise each clip to the same mono 24 kHz the rest of the pipeline uses, then
     concatenate with a fixed gap. Measuring after conversion, not before, keeps the
     timings honest: a resample can shift a duration by a sample or two. */
  // one working dir per voiceover, emptied first so a re-run cannot pick up stale clips
  const stem = path.basename(outWav).replace(/\.wav$/, '').replace(/^03-voice/, '');
  const partsDir = path.join(path.dirname(outWav), `.vo-parts${stem}`);
  fs.rmSync(partsDir, { recursive: true, force: true });
  ensureDir(partsDir);
  const rows = [];
  const listLines = [];
  let cursor = 0;
  for (let i = 0; i < clips.length; i++) {
    const out = path.join(partsDir, String(i).padStart(3, '0') + '.wav');
    await run('ffmpeg', ['-y', '-i', path.join(dir, clips[i]),
      '-ac', '1', '-ar', '24000', '-c:a', 'pcm_s16le', out]);
    const d = await ffprobeDuration(out);
    if (!(d > 0)) throw new Error(`${clips[i]} has no audio`);
    rows.push({ index: i, text: phrases[i].text, plain: phrases[i].plain,
      start: Number(cursor.toFixed(3)), end: Number((cursor + d).toFixed(3)) });
    listLines.push(`file '${out.replace(/'/g, "'\\''")}'`);
    cursor += d;
    if (i < clips.length - 1) {
      const sil = path.join(partsDir, `gap${String(i).padStart(3, '0')}.wav`);
      await run('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'anullsrc=r=24000:cl=mono',
        '-t', gap.toFixed(3), '-c:a', 'pcm_s16le', sil]);
      listLines.push(`file '${sil.replace(/'/g, "'\\''")}'`);
      cursor += gap;
    }
    log.info(`${clips[i]} → ${d.toFixed(2)}s  ${phrases[i].plain.slice(0, 44)}`);
  }
  const list = path.join(partsDir, 'concat.txt');
  fs.writeFileSync(list, listLines.join('\n'));
  await run('ffmpeg', ['-y', '-f', 'concat', '-safe', '0', '-i', list,
    '-c:a', 'pcm_s16le', '-ar', '24000', '-ac', '1', outWav]);
  rows.source = 'clips';
  log.ok(`${cursor.toFixed(2)}s of speech, phrase boundaries exact`);
  return rows;
}

/**
 * State the limits of a single-file alignment, every time.
 *
 * It would be nicer to score each join and warn only on the doubtful ones, but nothing
 * measurable separates a good alignment from a bad one here: on a take that aligns
 * perfectly the chosen pauses are no longer than the pauses inside the phrases, and on a
 * take that aligns badly the duration model fits the wrong answer just as well. Rather
 * than dress a guess up as a confidence score, say plainly what this path can and cannot
 * do, and name the alternative that needs no guessing at all.
 */
function noteOnAlignmentLimits(rows) {
  const pauses = rows.pauses || [];
  if (!pauses.length) return;
  const shortest = Math.min(...pauses);
  log.info(`phrase joins were cut in pauses of ${shortest.toFixed(2)}–${Math.max(...pauses).toFixed(2)}s`);
  if (shortest < 0.20) {
    log.warn(`the shortest of those is only ${shortest.toFixed(2)}s — too close to a pause inside a ` +
      `sentence to tell apart, so some captions may be out by a few tenths of a second.`);
  }
  log.info(`Boundaries here are inferred from your pauses, not heard. For exact timing, ` +
    `record one clip per phrase and use --vo-dir <folder>.`);
}

/** One silencedetect pass. Returns the quiet intervals it found, in order. */
export async function detectSilence(wav, noise, minSil) {
  let stderr = '';
  for (let attempt = 0; attempt < 2 && !stderr; attempt++) {
    try {
      const r = await run('ffmpeg', ['-i', wav, '-af', `silencedetect=noise=${noise}:d=${minSil}`,
        '-f', 'null', '-'], { maxBuffer: 1 << 24 });
      stderr = r.stderr;
    } catch (e) { stderr = e.stderr || ''; }
  }
  const sil = [];
  const re = /silence_start:\s*([-\d.]+)[\s\S]*?silence_end:\s*([\d.]+)/g;
  let m;
  while ((m = re.exec(stderr))) {
    const a = Math.max(0, Number(m[1])), b = Number(m[2]);
    if (b > a) sil.push({ start: a, end: b });
  }
  return sil.sort((x, y) => x.start - y.start);
}

/**
 * Pick the phrase boundaries from one set of detected pauses.
 *
 * Returns the timing rows and the mean cost per phrase, so callers can compare the
 * alignments that different detector settings produce and keep the most consistent one.
 */
export function alignFromSilence(silIn, phrases, total) {
  const sil = silIn.map((s) => ({ start: s.start, end: Math.min(total, s.end) })).filter((s) => s.end > s.start);

  /* Speech starts after any leading silence and stops before any trailing one, so the
     first caption does not sit on dead air and the last does not run past the voice. */
  let head = 0, tail = total;
  if (sil.length && sil[0].start <= 0.05) head = sil[0].end;
  if (sil.length && sil[sil.length - 1].end >= total - 0.05) tail = sil[sil.length - 1].start;
  if (tail - head < 0.5) throw new Error('almost no speech in the recording');

  const cands = sil
    .filter((s) => s.start > head + 0.05 && s.end < tail - 0.05)
    .map((s) => ({ t: (s.start + s.end) / 2, a: s.start, b: s.end, len: s.end - s.start }));

  const need = phrases.length - 1;
  if (need === 0) {
    return { cost: 0, rows: [{ index: 0, text: phrases[0].text, plain: phrases[0].plain,
      start: Number(head.toFixed(3)), end: Number(tail.toFixed(3)) }] };
  }
  if (cands.length < need) throw new Error(`found ${cands.length} pauses but need ${need}`);

  /* Speech time in [a, b): the span less whatever silence falls inside it. Comparing
     speech to speech keeps a phrase that happens to contain a long pause from looking
     like a phrase with more words in it. */
  const speechBetween = (a, b) => {
    let quiet = 0;
    for (const s of sil) {
      if (s.end <= a) continue;
      if (s.start >= b) break;
      quiet += Math.min(b, s.end) - Math.max(a, s.start);
    }
    return Math.max(0.02, b - a - quiet);
  };

  const ws = phrases.map((p) => p.plain.split(/\s+/).filter(Boolean).reduce((n, w) => n + weight(w), 0));
  const sumW = ws.reduce((a, b) => a + b, 0) || 1;
  const totalSpeech = speechBetween(head, tail);
  const predicted = ws.map((w) => (w / sumW) * totalSpeech);

  /* Cost of a phrase running between two cut points, as RELATIVE duration error:
     relative, so a half-second slip weighs the same on a short phrase as on a long one,
     and per phrase rather than cumulative, so one bad cut cannot drag every later cut
     with it — which is how the earlier cumulative scoring went wrong. */
  const LEN_PENALTY = 0.35;       // mild preference for cutting at a longer pause
  const maxLen = Math.max(...cands.map((c) => c.len), 0.001);
  const segCost = (i, a, b) => {
    const e = (speechBetween(a, b) - predicted[i]) / predicted[i];
    return e * e;
  };
  const cutPenalty = (j) => LEN_PENALTY * (1 - cands[j].len / maxLen);

  const C = cands.length;
  const INF = Infinity;
  const dp = Array.from({ length: need }, () => new Float64Array(C).fill(INF));
  const back = Array.from({ length: need }, () => new Int32Array(C).fill(-1));

  for (let j = 0; j < C; j++) dp[0][j] = segCost(0, head, cands[j].a) + cutPenalty(j);
  for (let i = 1; i < need; i++) {
    for (let j = i; j < C; j++) {
      let best = INF, bk = -1;
      for (let k = i - 1; k < j; k++) {
        if (dp[i - 1][k] === INF) continue;
        const c = dp[i - 1][k] + segCost(i, cands[k].b, cands[j].a);
        if (c < best) { best = c; bk = k; }
      }
      if (bk >= 0) { dp[i][j] = best + cutPenalty(j); back[i][j] = bk; }
    }
  }

  let last = -1, bestCost = INF;
  for (let j = need - 1; j < C; j++) {
    if (dp[need - 1][j] === INF) continue;
    /* The tail segment is phrase `need` — the one after the last boundary — not phrase
       `need - 1`, which is the one that boundary closes. */
    const c = dp[need - 1][j] + segCost(need, cands[j].b, tail);
    if (c < bestCost) { bestCost = c; last = j; }
  }
  if (last < 0) throw new Error('no consistent set of pauses');

  const picked = new Array(need);
  for (let i = need - 1; i >= 0; i--) { picked[i] = cands[last]; last = back[i][last]; }

  /* Cut in the middle of the chosen pause: the outgoing caption keeps its last word and
     the incoming one is up before its first. */
  const bounds = [head, ...picked.map((c) => c.t), tail];
  const rows = phrases.map((p, i) => ({
    index: i, text: p.text, plain: p.plain,
    start: Number(bounds[i].toFixed(3)), end: Number(bounds[i + 1].toFixed(3)),
  }));
  /* How decisive each chosen join was. Consecutive rows share a boundary, so the gap
     between them is always zero and says nothing; the pause the cut was made in is what
     tells you whether the narrator really broke there. */
  const lens = cands.map((c) => c.len).sort((a, b) => a - b);
  rows.pauses = picked.map((c) => Number(c.len.toFixed(3)));
  rows.medianPause = Number(lens[Math.floor(lens.length / 2)].toFixed(3));
  return { cost: bestCost / phrases.length, rows };
}

/**
 * Align a supplied recording to the known script.
 *
 * No speech recognition: we already know every word, so the only unknown is where the
 * phrase boundaries fall. Narrators pause between phrases, so ffmpeg's silencedetect gives
 * the candidates and a dynamic program picks the N-1 pauses that best match the durations
 * the script predicts. Needs nothing but ffmpeg — native on Windows ARM64.
 *
 * One detector setting is not enough: a quiet room wants a low threshold, a noisy one a
 * high threshold, and tight phrasing wants a short minimum pause. Guessing wrong hides the
 * real boundaries and the result is badly out. So run a small grid and keep the alignment
 * whose phrase durations best match what the script predicts.
 */
export async function alignBySilence(wav, phrases, total, opts = {}) {
  const noises = opts.noise ? [opts.noise] : ['-45dB', '-40dB', '-35dB', '-30dB', '-25dB'];
  const mins = opts.minSilence ? [opts.minSilence] : [0.08, 0.12, 0.20, 0.30];
  let best = null, bestAt = null;
  const failures = [];
  for (const noise of noises) {
    for (const minSil of mins) {
      let sil;
      try { sil = await detectSilence(wav, noise, minSil); }
      catch (e) { failures.push(`${noise}/${minSil}s: ${e.message}`); continue; }
      try {
        const got = alignFromSilence(sil, phrases, total);
        if (!best || got.cost < best.cost) { best = got; bestAt = { noise, minSil, pauses: sil.length }; }
      } catch (e) { failures.push(`${noise}/${minSil}s: ${e.message}`); }
    }
  }
  if (!best) throw new Error(failures[failures.length - 1] || 'no usable pauses found');
  best.rows.detector = bestAt;
  return best.rows;
}

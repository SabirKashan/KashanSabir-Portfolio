import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { ROOT, COLLAGE_DIR, RENDERS, loadTokens, ensureDir, runDir, readJson, exists, log,
  artifact, checkVariant } from './util.mjs';

const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json',
  '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff2': 'font/woff2',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.gif': 'image/gif',
};

/** Static server rooted at the repo so /collage/... and /runs/... both resolve. */
export function serve(root = ROOT) {
  const server = http.createServer((req, res) => {
    try {
      const url = decodeURIComponent(req.url.split('?')[0]);
      if (url === '/favicon.ico') { res.writeHead(204); return res.end(); }
      const file = path.join(root, path.normalize(url).replace(/^(\.\.[/\\])+/, ''));
      if (!file.startsWith(root) || !exists(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404); return res.end('not found');
      }
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      fs.createReadStream(file).pipe(res);
    } catch { res.writeHead(500); res.end('error'); }
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r({ server, port: server.address().port })));
}

/* Flags chosen for byte-identical output across runs: fixed DPR, no subpixel AA,
   no LCD text, sRGB forced. Without these, screenshots differ run to run. */
const DETERMINISTIC_ARGS = [
  '--force-color-profile=srgb',
  '--font-render-hinting=none',
  '--disable-font-subpixel-positioning',
  '--disable-lcd-text',
  '--hide-scrollbars',
  '--disable-gpu',
  '--force-device-scale-factor=1',
  '--disable-dev-shm-usage',
  '--disable-background-timer-throttling',
];

export async function openStage({ browser: channel = process.env.COLLAGE_BROWSER || 'chromium', port, aspect, cfg }) {
  const { chromium } = await import('playwright');
  const launchOpts = { args: DETERMINISTIC_ARGS };
  if (channel && channel !== 'chromium') launchOpts.channel = channel;
  /* COLLAGE_CHROME points at an existing Chromium/Chrome binary, for sandboxes and CI images
     where Playwright's own browser download is unavailable or version-mismatched. */
  if (process.env.COLLAGE_CHROME && channel === 'chromium') {
    launchOpts.executablePath = process.env.COLLAGE_CHROME;
    delete launchOpts.channel;
  }
  let browser;
  try {
    browser = await chromium.launch(launchOpts);
  } catch (e) {
    throw new Error(
      `Could not launch browser "${channel}": ${e.message}\n` +
      `  On Windows ARM64 use --browser msedge (Playwright ships no native ARM64 Chromium).`
    );
  }
  const dim = cfg.tokens.canvas.aspects[aspect];
  const page = await browser.newPage({ viewport: { width: dim.w, height: dim.h }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') log.warn(`page: ${m.text()}`); });
  page.on('pageerror', (e) => log.warn(`page error: ${e.message}`));
  await page.goto(`http://127.0.0.1:${port}/collage/stage/index.html`, { waitUntil: 'load' });
  const info = await page.evaluate((c) => window.COLLAGE.init(c), cfg);
  await page.waitForFunction(() => window.__COLLAGE_READY__ === true, null, { timeout: 60000 });
  return { browser, page, info, dim };
}

/** Dump individual frames as PNGs — how we eyeball the style without a full render. */
export async function renderStills(cfg, times, outDir, opts = {}) {
  ensureDir(outDir);
  const { server, port } = await serve();
  const { browser, page, info } = await openStage({ ...opts, port, aspect: cfg.aspect, cfg });
  log.ok(`stage ready — ${info.layers} layers at ${info.w}x${info.h}`);
  const out = [];
  for (const t of times) {
    await page.evaluate((tt) => window.COLLAGE.seek(tt), t);
    const f = path.join(outDir, `t${t.toFixed(2).replace('.', '_')}.png`);
    await page.screenshot({ path: f, type: 'png' });
    out.push(f);
  }
  await browser.close(); server.close();
  return out;
}

/** Full render: seek → screenshot → straight down ffmpeg's stdin (no PNGs on disk). */
export async function renderVideo(cfg, { outFile, audioFile, fps = 30, keepFrames = null, browser: ch, lossless = false, onProgress }) {
  const total = Math.round(cfg.duration * fps);
  const { server, port } = await serve();
  const { browser, page, dim } = await openStage({ browser: ch, port, aspect: cfg.aspect, cfg });

  /* Intermediate frame format. PNG encoding inside Chromium costs ~470 ms a frame at
     1080x1920 and dominates the whole render; JPEG at q97 costs ~90 ms and measures
     53 dB PSNR against the PNG — far above what the x264 pass below preserves anyway.
     --lossless switches back to PNG for archival renders. */
  const shot = lossless ? { type: 'png' } : { type: 'jpeg', quality: 97 };
  const frameExt = lossless ? 'png' : 'jpg';

  ensureDir(path.dirname(outFile));
  const args = ['-y', '-f', 'image2pipe', '-vcodec', lossless ? 'png' : 'mjpeg', '-framerate', String(fps), '-i', 'pipe:0'];
  if (audioFile && exists(audioFile)) args.push('-i', audioFile);
  /* The credits card plays on after the narration ends, so the audio must be padded with
     silence to the video length. Plain -shortest would truncate the video to the voiceover
     and drop the credits entirely. */
  const hasAudio = audioFile && exists(audioFile);
  args.push(
    '-map', '0:v:0',
    ...(hasAudio ? ['-map', '1:a:0', '-af', 'apad', '-c:a', 'aac', '-b:a', '192k', '-shortest'] : []),
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '18',
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
    '-vf', `scale=${dim.w}:${dim.h}:flags=lanczos`,
    outFile
  );
  const ff = spawn('ffmpeg', args, { stdio: ['pipe', 'ignore', 'pipe'] });
  let ffErr = '';
  ff.stderr.on('data', (d) => { ffErr += d.toString(); if (ffErr.length > 60000) ffErr = ffErr.slice(-20000); });
  const done = new Promise((res, rej) => {
    ff.on('error', rej);
    ff.on('close', (code) => (code === 0 ? res() : rej(new Error(`ffmpeg exited ${code}\n${ffErr.slice(-2500)}`))));
  });

  if (keepFrames) ensureDir(keepFrames);
  let ffGone = null;
  ff.stdin.on('error', (e) => { ffGone = e; });
  const t0 = Date.now();
  for (let i = 0; i < total; i++) {
    const t = i / fps;
    await page.evaluate((tt) => window.COLLAGE.seek(tt), t);
    const buf = await page.screenshot(shot);
    if (keepFrames) fs.writeFileSync(path.join(keepFrames, String(i).padStart(6, '0') + '.' + frameExt), buf);
    if (ffGone) throw new Error(`ffmpeg stopped reading at frame ${i} of ${total}: ${ffErr.slice(-800)}`);
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    if (onProgress && (i % 15 === 0 || i === total - 1)) onProgress(i + 1, total, Date.now() - t0);
  }
  ff.stdin.end();
  await done;
  await browser.close(); server.close();
  return outFile;
}

/** Quick visual check: a handful of stills instead of a full render. */
export async function stillsCli(slug, flags = {}) {
  if (!slug) throw new Error('Usage: collage stills <slug>');
  const dir = runDir(slug);
  const variant = checkVariant(flags.variant);
  const built = readJson(artifact(slug, '05-scenes.json', variant));
  const tokens = loadTokens();
  const aspects = flags.aspect === '16x9' ? ['16x9'] : flags.aspect === '9x16' ? ['9x16'] : ['9x16', '16x9'];
  const made = [];
  for (const aspect of aspects) {
    const cfg = { ...built, aspect, tokens, seed: built.seed || slug };
    // default: one frame mid-way through each scene, plus the credits card
    const times = flags.at
      ? String(flags.at).split(',').map(Number)
      : [...built.scenes.map((s) => s.start + s.dur * 0.55), built.credits.start + 1.0];
    const out = path.join(dir, 'stills', variant ? `${aspect}.${variant}` : aspect);
    log.step(`Stills ${aspect}: ${times.map((t) => t.toFixed(1) + 's').join(', ')}`);
    made.push(...await renderStills(cfg, times, out, { browser: flags.browser }));
  }
  made.forEach((f) => log.ok(f));
  return made;
}

/* ---------- CLI ---------- */
export async function renderCli(slug, flags = {}) {
  if (!slug) throw new Error('Usage: collage render <slug>');
  const dir = runDir(slug);
  const variant = checkVariant(flags.variant);
  const scenesFile = artifact(slug, '05-scenes.json', variant);
  if (!exists(scenesFile)) throw new Error(`No scene graph yet: ${scenesFile}`);
  const built = readJson(scenesFile);
  const tokens = loadTokens();
  const fps = Number(flags.fps || tokens.canvas.fps);
  const voiceFile = artifact(slug, '03-voice.wav', variant);
  const audio = exists(voiceFile) ? voiceFile : null;

  const aspects = flags.aspect === '9x16' ? ['9x16'] : flags.aspect === '16x9' ? ['16x9'] : ['9x16', '16x9'];
  const made = [];
  for (const aspect of aspects) {
    const cfg = { ...built, aspect, tokens, seed: built.seed || slug };
    if (flags.seconds) cfg.duration = Math.min(cfg.duration, Number(flags.seconds));
    const stem = variant ? `${slug}-${variant}` : slug;
    const outFile = path.join(RENDERS, aspect === '9x16' ? `${stem}.mp4` : `${stem}-16x9.mp4`);
    log.step(`Render ${aspect} — ${cfg.duration.toFixed(2)}s @ ${fps}fps (${Math.round(cfg.duration * fps)} frames)`);
    await renderVideo(cfg, {
      outFile, audioFile: audio, fps, browser: flags.browser, lossless: !!flags.lossless,
      keepFrames: flags.keepFrames ? path.join(dir, 'frames', aspect) : null,
      onProgress: (i, n, ms) => {
        const rate = i / (ms / 1000);
        process.stdout.write(`\r    ${i}/${n} frames  ${rate.toFixed(1)} fps  eta ${Math.round((n - i) / rate)}s   `);
      },
    });
    process.stdout.write('\n');
    const kb = Math.round(fs.statSync(outFile).size / 1024);
    log.ok(`${outFile} (${kb.toLocaleString()} KB)`);
    made.push(outFile);
  }
  return made;
}

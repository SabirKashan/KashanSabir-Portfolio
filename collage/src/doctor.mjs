import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { COLLAGE_DIR, exists, log } from './util.mjs';

const run = promisify(execFile);

const PASS = '\x1b[32mPASS\x1b[0m', FAIL = '\x1b[31mFAIL\x1b[0m', WARN = '\x1b[33mWARN\x1b[0m';

async function tryRun(cmd, args) {
  try { const { stdout, stderr } = await run(cmd, args, { timeout: 25000 }); return (stdout || stderr).trim(); }
  catch (e) { return null; }
}

export function pythonBin() {
  const venv = path.join(COLLAGE_DIR, '.venv');
  const win = path.join(venv, 'Scripts', 'python.exe');
  const nix = path.join(venv, 'bin', 'python');
  if (exists(win)) return win;
  if (exists(nix)) return nix;
  return process.platform === 'win32' ? 'python' : 'python3';
}

export function modelPaths() {
  const dir = path.join(COLLAGE_DIR, 'models');
  return { dir, model: path.join(dir, 'kokoro-v1.0.onnx'), voices: path.join(dir, 'voices-v1.0.bin') };
}

export async function doctor(flags = {}) {
  const rows = [];
  const add = (name, state, detail) => rows.push({ name, state, detail });

  // --- platform ---
  const arch = process.arch, plat = process.platform;
  const isWinArm = plat === 'win32' && arch === 'arm64';
  add('Node.js', Number(process.versions.node.split('.')[0]) >= 20 ? PASS : FAIL,
      `${process.version} ${plat}/${arch}${isWinArm ? '  (Windows on ARM — native)' : ''}`);
  add('CPU', PASS, `${os.cpus().length} cores, ${Math.round(os.totalmem() / 2 ** 30)} GB RAM`);

  // --- ffmpeg ---
  for (const bin of ['ffmpeg', 'ffprobe']) {
    const v = await tryRun(bin, ['-version']);
    if (!v) add(bin, FAIL, isWinArm
      ? 'not found — get ffmpeg-master-latest-winarm64-gpl.zip from BtbN/FFmpeg-Builds'
      : 'not found on PATH');
    else {
      const line = v.split('\n')[0].replace(/ Copyright.*/, '');
      const arm = /arm64|aarch64/i.test(v);
      add(bin, PASS, `${line}${isWinArm ? (arm ? '  [ARM64 native]' : '  [x64 — works emulated, slower]') : ''}`);
    }
  }

  // --- browser ---
  const want = flags.browser || process.env.COLLAGE_BROWSER || (isWinArm ? 'msedge' : 'chromium');
  try {
    const { chromium } = await import('playwright');
    const opts = { args: ['--disable-gpu', '--hide-scrollbars'] };
    if (want !== 'chromium') opts.channel = want;
    if (process.env.COLLAGE_CHROME && want === 'chromium') opts.executablePath = process.env.COLLAGE_CHROME;
    const b = await chromium.launch(opts);
    const ver = b.version();
    await b.close();
    add(`Browser (${want})`, PASS, `headless ${ver}${isWinArm && want === 'msedge' ? '  [native ARM64 Edge]' : ''}`);
  } catch (e) {
    add(`Browser (${want})`, FAIL, isWinArm
      ? 'use --browser msedge: Playwright ships no native ARM64 Chromium for Windows'
      : e.message.split('\n')[0].slice(0, 110));
  }

  // --- fonts ---
  const fontDir = path.join(COLLAGE_DIR, 'assets', 'fonts');
  const fonts = exists(fontDir) ? fs.readdirSync(fontDir).filter((f) => f.endsWith('.ttf')) : [];
  add('Fonts', fonts.length >= 15 ? PASS : FAIL, `${fonts.length}/15 bundled OFL/Apache faces`);

  // --- python + TTS ---
  const py = pythonBin();
  const pyv = await tryRun(py, ['-c', 'import sys;print("%d.%d"%sys.version_info[:2])']);
  add('Python', pyv ? PASS : WARN, pyv ? `${pyv} at ${py}` : 'not found — needed only for TTS / alignment');
  if (pyv) {
    const probe = await tryRun(py, ['-c',
      "import json\n" +
      "r={}\n" +
      "for m in ['onnxruntime','numpy','soundfile','kokoro_onnx','sherpa_onnx']:\n" +
      "    try:\n" +
      "        mod=__import__(m); r[m]=getattr(mod,'__version__','ok')\n" +
      "    except Exception as e: r[m]=None\n" +
      "print(json.dumps(r))"]);
    if (probe) {
      let r = {}; try { r = JSON.parse(probe); } catch {}
      const core = ['onnxruntime', 'numpy', 'soundfile', 'kokoro_onnx'];
      const missing = core.filter((m) => !r[m]);
      add('Kokoro TTS deps', missing.length ? WARN : PASS,
          missing.length ? `missing: ${missing.join(', ')} — pip install -r collage/py/requirements.txt`
                         : `onnxruntime ${r.onnxruntime}, numpy ${r.numpy}`);
      add('Alignment (sherpa-onnx)', r.sherpa_onnx ? PASS : WARN,
          r.sherpa_onnx ? `v${r.sherpa_onnx}` : 'optional — only for your own recordings');
    }
  }

  const { model, voices } = modelPaths();
  const haveModel = exists(model) && exists(voices);
  add('Kokoro model', haveModel ? PASS : WARN,
      haveModel ? `${(fs.statSync(model).size / 2 ** 20).toFixed(0)} MB + voices`
                : 'not downloaded yet — "collage voice <slug>" fetches it (~330 MB)');

  // --- report ---
  const w = Math.max(...rows.map((r) => r.name.length));
  console.log('');
  for (const r of rows) console.log(`  ${r.state}  ${r.name.padEnd(w)}  ${r.detail}`);
  console.log('');
  const fails = rows.filter((r) => r.state === FAIL).length;
  if (fails) log.err(`${fails} blocking problem(s)`); else log.ok('ready to render');
  return rows;
}

#!/usr/bin/env node
/*
 * collage — Vox-style paper-collage explainer videos.
 *
 * Node's built-in fetch ignores HTTPS_PROXY unless NODE_USE_ENV_PROXY is set *before* startup,
 * so in a proxied sandbox we re-exec once with it set. On a normal machine (your Surface) there
 * is no proxy, so nothing re-execs and this costs nothing.
 */
if ((process.env.HTTPS_PROXY || process.env.https_proxy) && !process.env.NODE_USE_ENV_PROXY) {
  const { spawnSync } = await import('node:child_process');
  const r = spawnSync(process.execPath, process.argv.slice(1), {
    stdio: 'inherit',
    env: { ...process.env, NODE_USE_ENV_PROXY: '1', NODE_NO_WARNINGS: '1' },
  });
  process.exit(r.status ?? 1);
}

import { slugify, log } from '../src/util.mjs';

/** Tiny arg parser — keeps npm dependencies down to Playwright alone. */
function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const [k, inline] = a.slice(2).split('=');
      const key = k.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      if (inline !== undefined) flags[key] = inline;
      else if (argv[i + 1] && !argv[i + 1].startsWith('--')) flags[key] = argv[++i];
      else flags[key] = true;
    } else positional.push(a);
  }
  return { positional, flags };
}

const HELP = `
collage — paper-collage explainer videos from one topic

  collage doctor                      check this machine can run the pipeline
  collage research "<topic>"          Wikipedia facts        → runs/<slug>/00-research.json
  collage scout    "A; B; C"          is a topic filmable? article depth + free imagery
  collage assets   <slug>             free-licensed photos   → 02-assets.json + CREDITS.txt
  collage voice    <slug> [--vo f.wav]  voiceover            → 03-voice.wav + 04-timing.json
                          [--vo-dir d/]  your voice, one clip per phrase (exact timing)
  collage build    <slug>             compose + validate scenes → 05-scenes.json
  collage lint     <slug>             re-validate the scene graph
  collage stills   <slug> [--at 1,5,9] contact sheet of frames → runs/<slug>/stills/
  collage render   <slug>             frames + MP4           → renders/<slug>.mp4

Common flags
  --aspect 9x16|16x9|both   default both        --seconds <n>   cap duration (test renders)
  --voice <id>              Kokoro voice        --cutout torn|auto
  --browser msedge|chrome|chromium             --fps <n>        default 30
  --subs en|ur|both         subtitle languages  --lang en-us|ur  voiceover language
  --variant <name>          a second voiceover of the same topic, kept side by side:
                            03-voice.<name>.wav, 04-timing/05-scenes.<name>.json,
                            renders/<slug>-<name>.mp4. Pass it to voice, build,
                            stills and render alike.
  --keep-frames             keep frames for debugging
  --lossless                PNG frames instead of JPEG q97 (~5x slower)
`;

const commands = {
  doctor:   async (_p, f) => (await import('../src/doctor.mjs')).doctor(f),
  research: async (p, f) => {
    const topic = p.join(' ').trim();
    if (!topic) throw new Error('Usage: collage research "<topic>"');
    return (await import('../src/research.mjs')).research(topic, { slug: f.slug || slugify(topic) });
  },
  assets:   async (p, f) => (await import('../src/assets.mjs')).assets(p[0], f),
  scout:    async (p, f) => (await import('../src/scout.mjs')).scout(p.join(' '), f),
  voice:    async (p, f) => (await import('../src/voice.mjs')).voice(p[0], f),
  build:    async (p, f) => (await import('../src/build.mjs')).build(p[0], f),
  lint:     async (p, f) => (await import('../src/scenes.mjs')).lintCli(p[0], f),
  render:   async (p, f) => (await import('../src/render.mjs')).renderCli(p[0], f),
  stills:   async (p, f) => (await import('../src/render.mjs')).stillsCli(p[0], f),
};

const { positional, flags } = parseArgs(process.argv.slice(2));
const [cmd, ...rest] = positional;

if (!cmd || flags.help || cmd === 'help') { console.log(HELP); process.exit(cmd ? 0 : 1); }
if (!commands[cmd]) { log.err(`Unknown command "${cmd}"`); console.log(HELP); process.exit(1); }

try {
  await commands[cmd](rest, flags);
} catch (e) {
  log.err(e.message);
  if (flags.debug) console.error(e.stack);
  process.exit(1);
}

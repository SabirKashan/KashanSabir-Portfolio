import path from 'node:path';
import { runDir, readJson, writeJson, exists, loadTokens, log, artifact, checkVariant } from './util.mjs';
import { parseScript } from './script.mjs';
import { composeScenes, lint } from './scenes.mjs';
import { creditsCardText } from './assets.mjs';

export async function build(slug, flags = {}) {
  if (!slug) throw new Error('Usage: collage build <slug>');
  const dir = runDir(slug);
  const variant = checkVariant(flags.variant);
  /* Research and photos are shared by every variant of a topic; the voiceover and
     everything downstream of it are per-variant. */
  const need = (f, hint, v) => {
    const p = artifact(slug, f, v);
    if (!exists(p)) throw new Error(`${path.basename(p)} missing — run "${hint}" first`);
    return readJson(p);
  };

  const research = need('00-research.json', `collage research "<topic>"`);
  const assetsData = need('02-assets.json', `collage assets ${slug}`);
  const voiceHint = `collage voice ${slug}${variant ? ` --variant ${variant}` : ''}`;
  const timing = need('04-timing.json', voiceHint, variant);
  const { meta, phrases, hasUrdu } = parseScript(slug);
  const tokens = loadTokens();

  if (timing.phrases.length !== phrases.length)
    throw new Error(`script has ${phrases.length} phrases but ${path.basename(artifact(slug, '04-timing.json', variant))} has ${timing.phrases.length}. Re-run "${voiceHint}" after editing the script.`);

  const timed = phrases.map((p, i) => ({
    text: p.text, plain: p.plain,
    ...(p.textUr ? { textUr: p.textUr } : {}),
    start: timing.phrases[i].start, end: timing.phrases[i].end,
  }));

  /* Which subtitle languages go on screen. Asking for Urdu without an Urdu script is a
     typo, not a request for blank captions, so it stops here. */
  const subs = flags.subs || meta.subs || (hasUrdu ? 'both' : 'en');
  if (!['en', 'ur', 'both'].includes(subs))
    throw new Error(`--subs must be en, ur or both (got "${subs}")`);
  if (subs !== 'en' && !hasUrdu)
    throw new Error(`--subs ${subs} needs a "# Script (Urdu)" section in 01-script.md`);

  const title = meta.title || research.source.title;
  const subtitle = meta.subtitle || research.description || '';
  const credits = creditsCardText(research, assetsData.chosen);

  const built = composeScenes({
    slug, title: title.toUpperCase(), subtitle, phrases: timed,
    assets: assetsData.chosen, flagImages: assetsData.flags || [],
    credits, tokens, aspect: '9x16', subs,
  });
  built.title = title;
  built.variant = variant;
  built.audioDuration = timing.duration;

  // Both aspects must pass before anything renders.
  let errors = 0;
  for (const aspect of ['9x16', '16x9']) {
    for (const p of lint({ ...built, aspect }, tokens)) {
      if (p.level === 'error') { errors++; log.err(`${aspect}: ${p.msg}`); }
      else log.warn(`${aspect}: ${p.msg}`);
    }
  }
  if (errors) throw new Error(`${errors} blocking problem(s) — scene graph not written`);

  const out = artifact(slug, '05-scenes.json', variant);
  writeJson(out, built);
  log.ok(`→ ${out}`);
  log.info(`${built.scenes.length} scenes, ${built.duration.toFixed(2)}s total (${timing.duration.toFixed(2)}s audio + ${tokens.credits.holdSeconds}s credits)`);
  log.info(`subtitles: ${subs === 'both' ? 'English + Urdu' : subs === 'ur' ? 'Urdu only' : 'English only'}`);
  return built;
}

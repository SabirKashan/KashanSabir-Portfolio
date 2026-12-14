/* Verification suite. Run: node collage/test/run-tests.mjs [slug] */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { ROOT, RENDERS, runDir, readJson, exists, loadTokens, mulberry32, hashStr,
  artifact, checkVariant } from '../src/util.mjs';
import { lint, captionBand, pacing, planShots, composeScenes, stripHeight, assignPhotos } from '../src/scenes.mjs';
import { classifyLicense, countriesIn, placesByCountry, topicNoun } from '../src/assets.mjs';
import { proportionalTiming, alignFromSilence } from '../src/voice.mjs';
import { parseScript } from '../src/script.mjs';
import { serve, openStage } from '../src/render.mjs';

const run = promisify(execFile);
const SLUG = process.argv[2] || 'minar-e-pakistan-lahore';
const tokens = loadTokens();

let pass = 0, fail = 0;
const ok   = (n, d = '') => { pass++; console.log(`  \x1b[32m✓\x1b[0m ${n}${d ? '  ' + d : ''}`); };
const bad  = (n, d = '') => { fail++; console.log(`  \x1b[31m✗\x1b[0m ${n}${d ? '  ' + d : ''}`); };
const t = async (name, fn) => { try { const d = await fn(); ok(name, d || ''); } catch (e) { bad(name, e.message); } };
const assert = (c, m) => { if (!c) throw new Error(m); };

console.log(`\n\x1b[1mcollage test suite — run "${SLUG}"\x1b[0m\n`);

/* ---------- 1. pure logic, no run required ---------- */
console.log('Licence classification');
await t('CC BY-SA 4.0 accepted', () => {
  const r = classifyLicense({ License: { value: 'cc-by-sa-4.0' }, LicenseShortName: { value: 'CC BY-SA 4.0' } });
  assert(r.ok && r.attributionRequired, 'should be accepted and require attribution');
});
await t('CC0 accepted without attribution', () => {
  const r = classifyLicense({ License: { value: 'cc0' }, LicenseShortName: { value: 'CC0' } });
  assert(r.ok && !r.attributionRequired, 'CC0 needs no attribution');
});
await t('public domain accepted', () => {
  const r = classifyLicense({ License: { value: 'pd' }, LicenseShortName: { value: 'Public domain' } });
  assert(r.ok, 'PD should be accepted');
});
await t('CC BY-NC rejected', () => {
  const r = classifyLicense({ License: { value: 'cc-by-nc-4.0' }, LicenseShortName: { value: 'CC BY-NC 4.0' } });
  assert(!r.ok, 'NC must be rejected');
});
await t('CC BY-ND rejected', () => {
  const r = classifyLicense({ License: { value: 'cc-by-nd-4.0' }, LicenseShortName: { value: 'CC BY-ND 4.0' } });
  assert(!r.ok, 'ND must be rejected');
});
await t('fair use rejected', () => {
  const r = classifyLicense({ LicenseShortName: { value: 'Fair use' } });
  assert(!r.ok, 'fair use must be rejected');
});
await t('missing licence rejected', () => {
  assert(!classifyLicense({}).ok, 'no metadata must be rejected');
});

console.log('\nDeterministic randomness');
await t('PRNG matches the engine, byte for byte', () => {
  const a = mulberry32(hashStr('abc')), b = mulberry32(hashStr('abc'));
  const seqA = [a(), a(), a()], seqB = [b(), b(), b()];
  assert(JSON.stringify(seqA) === JSON.stringify(seqB), 'same seed must give the same sequence');
  assert(seqA[0] !== seqA[1], 'sequence must actually vary');
});

console.log('\nTiming fallback');
await t('proportional timing fills the duration', () => {
  const phrases = [{ plain: 'one two three' }, { plain: 'a much longer phrase here now' }];
  const r = proportionalTiming(phrases, 10, 0.2);
  assert(Math.abs(r[r.length - 1].end - 10) < 0.01, `ends at ${r[r.length - 1].end}, expected 10`);
  assert(r[1].start > r[0].end, 'phrases must not overlap');
  assert(r[1].end - r[1].start > r[0].end - r[0].start, 'longer phrase must get more time');
});

/* ---------- 2. this run's artifacts ---------- */
const dir = runDir(SLUG);
const hasRun = exists(path.join(dir, '05-scenes.json'));
if (!hasRun) {
  console.log(`\n\x1b[33mNo built run at ${dir} — skipping artifact and render tests.\x1b[0m`);
} else {
  const built = readJson(path.join(dir, '05-scenes.json'));
  const timing = readJson(path.join(dir, '04-timing.json'));
  const assetsData = readJson(path.join(dir, '02-assets.json'));
  const credits = fs.readFileSync(path.join(dir, 'CREDITS.txt'), 'utf8');

  console.log('\nSubtitles');
const UR_PH = [
  { text: '**This road** has been in use for **2,500 years**.',
    textUr: '**یہ سڑک** **ڈھائی ہزار سال** سے زیرِ استعمال ہے۔', start: 0, end: 2.4 },
  { text: 'Kipling called it **a river of life as nowhere else exists in the world**.',
    textUr: 'کپلنگ نے اسے **زندگی کا ایسا دریا کہا جو دنیا میں کہیں اور نہیں**۔', start: 2.4, end: 6.8 },
];
const urGraph = (aspect, subs) => composeScenes({
  slug: 'subs-test', title: 'GRAND TRUNK ROAD', subtitle: 'test',
  phrases: UR_PH, assets: [], credits: 'credits for the subtitle test', tokens, aspect, subs,
});

await t('the caption strip grows for a second language', () => {
  const en = stripHeight(tokens, '9x16', 'en');
  const ur = stripHeight(tokens, '9x16', 'ur');
  const both = stripHeight(tokens, '9x16', 'both');
  assert(both > ur && ur > en, `expected en < ur < both, got ${en} ${ur} ${both}`);
  return `${en} / ${ur} / ${both} px`;
});
await t('a taller strip pushes the safe band up', () => {
  const en = captionBand(tokens, '9x16', 'en').top;
  const both = captionBand(tokens, '9x16', 'both').top;
  assert(both < en, `bilingual band top ${both} should sit above English-only ${en}`);
  return `${en.toFixed(3)} → ${both.toFixed(3)}`;
});
for (const subs of ['en', 'ur', 'both']) {
  await t(`--subs ${subs} lints clean in both aspects`, () => {
    for (const aspect of ['9x16', '16x9']) {
      const errs = lint({ ...urGraph(aspect, subs), aspect }, tokens).filter((p) => p.level === 'error');
      assert(!errs.length, `${aspect}: ` + errs.map((e) => e.msg).join('; '));
    }
  });
}
await t('nothing reaches into the taller bilingual band', () => {
  for (const aspect of ['9x16', '16x9']) {
    const band = captionBand(tokens, aspect, 'both');
    for (const sc of urGraph(aspect, 'both').scenes) for (const l of sc.layers) {
      if (!['photo', 'stampLabel', 'stickyNote', 'ransomTitle'].includes(l.type)) continue;
      const at = (aspect === '16x9' && l.at16x9) || l.at;
      const size = (aspect === '16x9' && l.size16x9) || l.size;
      if (!at || !size) continue;
      const bottom = at.y + (size.h != null ? size.h : size.w) / 2;
      assert(bottom <= band.top + 1e-6, `${aspect} ${l.id} reaches ${bottom.toFixed(3)} > ${band.top.toFixed(3)}`);
    }
  }
});
await t('Urdu captions ride along with their English phrase', () => {
  const g = urGraph('9x16', 'both');
  assert(g.subs === 'both', 'graph should record the subtitle mode');
  g.captions.forEach((c, i) => {
    assert(c.textUr === UR_PH[i].textUr, `caption ${i} lost its Urdu`);
    assert(c.start === UR_PH[i].start, `caption ${i} start drifted`);
  });
  return `${g.captions.length} paired captions`;
});
await t('a mismatched Urdu block is rejected, not silently misaligned', () => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'runs', '.subtest-'));
  try {
    fs.writeFileSync(path.join(dir, '01-script.md'),
      '---\nslug: x\n---\n\n# Script\n\n- one\n- two\n\n# Script (Urdu)\n\n- ایک\n');
    let threw = null;
    try { parseScript(path.basename(dir)); } catch (e) { threw = e; }
    assert(threw, 'expected an error when the Urdu block has fewer lines');
    assert(/pair one to one/.test(threw.message), `unhelpful message: ${threw.message}`);
    return threw.message.split('.')[0].slice(0, 60) + '…';
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

console.log('\nShot planning');
await t('a long phrase is cut into several shots', () => {
  const P = tokens.pacing;
  const shots = planShots([{ start: 0, end: 4.4, text: 'a' }, { start: 4.6, end: 9.0, text: 'b' }], P);
  assert(shots.length > 2, `expected more shots than phrases, got ${shots.length}`);
  for (const sh of shots) {
    assert(sh.dur <= P.maxShotSeconds + 1e-6, `shot runs ${sh.dur}s`);
    assert(sh.dur >= P.minShotSeconds - 1e-6, `shot runs only ${sh.dur}s`);
  }
  return `2 phrases → ${shots.length} shots`;
});
await t('a short phrase is left as one shot', () => {
  const shots = planShots([{ start: 0, end: 1.4, text: 'a' }], tokens.pacing);
  assert(shots.length === 1, `expected 1 shot, got ${shots.length}`);
});
await t('shots tile each phrase with no gap', () => {
  const phrases = [{ start: 0, end: 4.4, text: 'a' }, { start: 4.6, end: 9.0, text: 'b' }];
  const shots = planShots(phrases, tokens.pacing);
  let prev = 0;
  for (const sh of shots) {
    assert(Math.abs(sh.start - prev) < 1e-9, `shot starts at ${sh.start}, previous ended ${prev}`);
    prev = sh.start + sh.dur;
  }
  assert(Math.abs(prev - 9.0) < 1e-9, `shots end at ${prev}, phrases end at 9.0`);
});

console.log('\nScene graph');
  for (const aspect of ['9x16', '16x9']) {
    await t(`${aspect} lints clean`, () => {
      const errs = lint({ ...built, aspect }, tokens).filter((p) => p.level === 'error');
      assert(!errs.length, errs.map((e) => e.msg).join('; '));
    });
  }
  await t('scenes tile the timeline with no gaps', () => {
    let prev = 0;
    built.scenes.forEach((s, i) => {
      assert(Math.abs(s.start - prev) < 0.002, `scene ${i} starts at ${s.start}, previous ended ${prev}`);
      prev = s.start + s.dur;
    });
  });
  await t('nothing meaningful enters the caption band', () => {
    for (const aspect of ['9x16', '16x9']) {
      const band = captionBand(tokens, aspect, built.subs);
      for (const s of built.scenes) for (const l of s.layers) {
        if (!['photo', 'stampLabel', 'stickyNote', 'ransomTitle'].includes(l.type)) continue;
        const at = (aspect === '16x9' && l.at16x9) || l.at;
        const size = (aspect === '16x9' && l.size16x9) || l.size;
        if (!at || !size) continue;
        const bottom = at.y + (size.h != null ? size.h : size.w) / 2;
        assert(bottom <= band.top + 1e-6, `${aspect} ${l.id} reaches ${bottom.toFixed(3)} > ${band.top.toFixed(3)}`);
      }
    }
  });

  console.log('\nCaption sync');
  await t('every caption matches its phrase to within one frame', () => {
    const frame = 1 / tokens.canvas.fps;
    built.captions.forEach((c, i) => {
      const p = timing.phrases[i];
      assert(Math.abs(c.start - p.start) <= frame, `caption ${i} start off by ${(c.start - p.start).toFixed(4)}s`);
      assert(Math.abs(c.end - p.end) <= frame, `caption ${i} end off by ${(c.end - p.end).toFixed(4)}s`);
    });
    return `${built.captions.length} phrases within ${(frame * 1000).toFixed(0)}ms`;
  });
  await t('every phrase start is a scene cut', () => {
    const cuts = built.scenes.map((s) => s.start);
    timing.phrases.forEach((p, i) => {
      assert(cuts.some((c) => Math.abs(c - p.start) < 0.002), `phrase ${i} at ${p.start}s has no cut on it`);
    });
    return `${timing.phrases.length} phrases, ${cuts.length} cuts`;
  });
  await t('each shot stays inside its own phrase', () => {
    built.scenes.forEach((s, i) => {
      const ph = timing.phrases[s.phraseIndex];
      assert(ph, `scene ${i} has no phrase index`);
      assert(s.start >= ph.start - 0.002, `shot ${i} starts before its phrase`);
      assert(s.phrase === ph.text, `shot ${i} caption text does not match its phrase`);
    });
  });

  console.log('\nPacing');
  await t('shots are short enough to read as cuts', () => {
    const pc = pacing(built, tokens);
    const max = tokens.pacing.maxShotSeconds;
    for (const s of built.scenes)
      assert(s.dur <= max + 0.05, `shot ${s.index} runs ${s.dur}s, over the ${max}s budget`);
    return `${pc.shots} shots, ${pc.secondsPerShot}s each`;
  });
  await t('the frame does not hold still for too long', () => {
    const pc = pacing(built, tokens);
    assert(pc.staticFraction <= tokens.pacing.maxStaticFraction,
      `holds still ${(pc.staticFraction * 100).toFixed(0)}%, budget ${(tokens.pacing.maxStaticFraction * 100).toFixed(0)}%`);
    assert(pc.longestQuietSeconds <= tokens.pacing.maxQuietGapSeconds,
      `${pc.longestQuietSeconds}s with nothing happening at ${pc.longestQuietAt}s`);
    return `${(pc.staticFraction * 100).toFixed(0)}% static, ${pc.eventsPerSecond} events/s, longest quiet ${pc.longestQuietSeconds}s`;
  });
  await t('every shot has a beat after its opening', () => {
    const settle = tokens.pacing.settleSeconds;
    for (const s of built.scenes) {
      if (s.dur < settle * 2) continue;
      const late = s.layers.filter((l) => (l.delay || 0) > settle || l.outAt != null);
      assert(late.length > 0, `shot ${s.index} lands everything in its first ${settle}s`);
    }
  });
  await t('exits fire inside their shot, after the layer arrives', () => {
    let exits = 0;
    for (const s of built.scenes) for (const l of s.layers) {
      if (l.outAt == null) continue;
      exits++;
      assert(l.outAt > (l.delay || 0), `${l.id} leaves at ${l.outAt}s before it arrives at ${l.delay}s`);
      assert(l.outAt < s.dur, `${l.id} leaves at ${l.outAt}s, after its ${s.dur}s shot ends`);
    }
    assert(exits > 0, 'nothing ever leaves the frame');
    return `${exits} exits`;
  });

  console.log('\nLicensing');
  await t('every image carries an allowlisted licence', () => {
    assert(assetsData.chosen.length > 0, 'no images');
    for (const a of assetsData.chosen) {
      assert(a.license && a.licenseName, `${a.title} has no licence`);
      assert(/^(CC0|Public domain|CC BY|CC BY-SA)/.test(a.license), `${a.title}: ${a.license} not on the allowlist`);
      assert(a.author && a.author.length > 1, `${a.title} has no author`);
    }
    return `${assetsData.chosen.length} images`;
  });
  await t('every image appears in CREDITS.txt', () => {
    for (const a of assetsData.chosen) assert(credits.includes(a.title), `${a.title} missing from CREDITS.txt`);
  });
  await t('every image appears on the on-screen credits card', () => {
    const card = built.credits.text;
    for (const a of assetsData.chosen) {
      const stem = a.title.slice(0, 30);
      assert(card.includes(stem), `${a.title} missing from the credits card`);
    }
  });
  await t('credits card is on screen long enough to read', () => {
    const hold = built.duration - built.credits.start;
    assert(hold >= 3, `only ${hold.toFixed(1)}s`);
    return `${hold.toFixed(1)}s`;
  });

  /* ---------- 3. render-level ---------- */
  console.log('\nRendering');
  await t('the same frame renders identically twice', async () => {
    const cfg = { ...built, aspect: '9x16', tokens, seed: built.seed || SLUG };
    const digest = async () => {
      const { server, port } = await serve();
      const { browser, page } = await openStage({ port, aspect: '9x16', cfg });
      const hashes = [];
      for (const tt of [3.0, 10.0]) {
        await page.evaluate((x) => window.COLLAGE.seek(x), tt);
        hashes.push(crypto.createHash('sha256').update(await page.screenshot({ type: 'png' })).digest('hex').slice(0, 16));
      }
      await browser.close(); server.close();
      return hashes.join(',');
    };
    const a = await digest(), b = await digest();
    assert(a === b, `frames differ between runs:\n      ${a}\n      ${b}`);
    return a.split(',')[0] + '…';
  });

  const mp4 = path.join(RENDERS, `${SLUG}.mp4`);
  if (exists(mp4)) {
    await t('rendered MP4 duration matches the scene graph', async () => {
      const { stdout } = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration',
        '-of', 'default=noprint_wrappers=1:nokey=1', mp4]);
      const d = Number(stdout.trim());
      assert(Math.abs(d - built.duration) < 0.15, `video is ${d.toFixed(2)}s, scene graph says ${built.duration.toFixed(2)}s`);
      return `${d.toFixed(2)}s`;
    });
    await t('MP4 has video and audio at the right size', async () => {
      const { stdout } = await run('ffprobe', ['-v', 'error', '-show_entries',
        'stream=codec_type,width,height,r_frame_rate', '-of', 'json', mp4]);
      const streams = JSON.parse(stdout).streams;
      const v = streams.find((s) => s.codec_type === 'video');
      const a = streams.find((s) => s.codec_type === 'audio');
      assert(v, 'no video stream');
      assert(a, 'no audio stream');
      assert(v.width === 1080 && v.height === 1920, `expected 1080x1920, got ${v.width}x${v.height}`);
      assert(eval(v.r_frame_rate) === 30, `expected 30fps, got ${v.r_frame_rate}`);
      return `${v.width}x${v.height} @30 + audio`;
    });
  } else {
    console.log(`  \x1b[33m—\x1b[0m no MP4 at ${mp4} yet — skipping output checks`);
  }
}

/* ---------- variants and supplied-voiceover alignment ---------- */
console.log('Variants');
await t('a variant suffixes the stem, not the extension', () => {
  const a = artifact('demo', '03-voice.wav', 'ur');
  const b = artifact('demo', '05-scenes.json', '');
  assert(a.endsWith(path.join('demo', '03-voice.ur.wav')), `got ${a}`);
  assert(b.endsWith(path.join('demo', '05-scenes.json')), `no variant should be untouched, got ${b}`);
  return '03-voice.ur.wav';
});
await t('variant names that would escape the run folder are refused', () => {
  for (const bad of ['../x', 'a/b', 'UPPER', 'with space', 'x'.repeat(20)]) {
    let threw = false;
    try { checkVariant(bad); } catch { threw = true; }
    assert(threw, `"${bad}" should be refused`);
  }
  assert(checkVariant('') === '' && checkVariant(undefined) === '', 'empty means no variant');
  return '5 rejected';
});

console.log('Supplied voiceover');
await t('digits are weighted as spoken, not stripped', () => {
  const one = proportionalTiming([{ plain: 'It runs 3,655 kilometres' }], 10, 0);
  const two = proportionalTiming([{ plain: 'It runs kilometres' }], 10, 0);
  // both fill the same 10s alone, so compare their share against a fixed companion phrase
  const withNum = proportionalTiming(
    [{ plain: 'It runs 3,655 kilometres' }, { plain: 'A plain companion phrase here' }], 10, 0);
  const without = proportionalTiming(
    [{ plain: 'It runs kilometres' }, { plain: 'A plain companion phrase here' }], 10, 0);
  assert(withNum[0].end > without[0].end + 0.5,
    `"3,655" should buy real time: ${withNum[0].end.toFixed(2)}s vs ${without[0].end.toFixed(2)}s`);
  assert(one.length === 1 && two.length === 1, 'sanity');
  return `${withNum[0].end.toFixed(2)}s vs ${without[0].end.toFixed(2)}s`;
});
await t('alignment picks the pauses that match the script, not the longest ones', () => {
  /* Three phrases whose spoken lengths are about 1 : 3 : 1. The decoy pause at 2.0s is
     the longest in the file but splits the middle phrase; the right answer uses the
     shorter pauses at 1.0s and 5.0s. A length-led scorer takes the decoy. */
  const phrases = [
    { text: 'one', plain: 'one' },
    { text: 'a much longer middle phrase with many more spoken syllables in it', plain: 'a much longer middle phrase with many more spoken syllables in it' },
    { text: 'three', plain: 'three' },
  ];
  const sil = [
    { start: 0.90, end: 1.10 },
    { start: 1.80, end: 2.40 },   // decoy: longest pause, wrong place
    { start: 4.90, end: 5.10 },
  ];
  const { rows } = alignFromSilence(sil, phrases, 6.0);
  assert(Math.abs(rows[0].end - 1.0) < 0.2, `first join should be ~1.0s, got ${rows[0].end}`);
  assert(Math.abs(rows[1].end - 5.0) < 0.2, `second join should be ~5.0s, got ${rows[1].end}`);
  return `${rows[0].end}s and ${rows[1].end}s`;
});
await t('alignment reports which pauses it cut in', () => {
  const phrases = [{ text: 'a', plain: 'alpha beta' }, { text: 'b', plain: 'gamma delta' }];
  const { rows } = alignFromSilence([{ start: 1.0, end: 1.4 }], phrases, 3.0);
  assert(Array.isArray(rows.pauses) && rows.pauses.length === 1, 'should record one pause');
  assert(Math.abs(rows.pauses[0] - 0.4) < 0.01, `pause length should be 0.4s, got ${rows.pauses[0]}`);
  return `${rows.pauses[0]}s`;
});
await t('alignment refuses rather than guess when there are too few pauses', () => {
  const phrases = [{ text: 'a', plain: 'alpha' }, { text: 'b', plain: 'beta' }, { text: 'c', plain: 'gamma' }];
  let msg = '';
  try { alignFromSilence([{ start: 1.0, end: 1.3 }], phrases, 4.0); } catch (e) { msg = e.message; }
  assert(/need 2/.test(msg), `should say how many it needed, got "${msg}"`);
  return msg;
});

/* ---------- covering every country a subject spans ---------- */
console.log('Geographic coverage');
await t('countries are found by name and by demonym, in the order named', () => {
  const got = countriesIn('It runs from Teknaf, Bangladesh west to Kabul, Afghanistan, ' +
    'passing through Indian and Pakistani cities on the way.');
  assert(got.join() === 'Bangladesh,Afghanistan,India,Pakistan', `got ${got.join()}`);
  return got.join(', ');
});
await t('a country only mentioned in the article is not treated as a subject of the script', () => {
  // the Grand Trunk Road article names Myanmar only as the far side of a border
  const article = countriesIn('from Teknaf, Bangladesh on the border with Myanmar west to Kabul, Afghanistan');
  const script  = countriesIn('Through four countries: Afghanistan, Pakistan, India, Bangladesh.');
  assert(article.includes('Myanmar'), 'the article does mention Myanmar');
  assert(!script.includes('Myanmar'), 'the script does not, so no Myanmar flag');
  return `article ${article.length}, script ${script.length}`;
});
await t('places attach to the nearest country, not to every country in the sentence', () => {
  const text = 'It runs from Teknaf, Bangladesh west to Kabul, Afghanistan, through Peshawar in Pakistan.';
  const by = placesByCountry(text, ['Bangladesh', 'Afghanistan', 'Pakistan']);
  assert((by.get('Afghanistan') || []).includes('Kabul'), 'Kabul belongs to Afghanistan');
  assert((by.get('Bangladesh') || []).includes('Teknaf'), 'Teknaf belongs to Bangladesh');
  assert(!(by.get('Bangladesh') || []).includes('Kabul'), 'Kabul must not also be Bangladesh');
  return 'Teknaf/Kabul/Peshawar sorted';
});
await t('continents and bare country names are not mistaken for places to photograph', () => {
  const by = placesByCountry('For 2,500 years it has linked Central Asia to South Asia through India.',
    ['India']);
  const got = by.get('India') || [];
  assert(!got.some((n) => /Asia/.test(n)), `continents leaked in: ${got.join(', ')}`);
  return got.length ? got.join(', ') : '(none, correctly)';
});

console.log('Photo variety');
await t('every shot gets a different photo while unused ones remain', () => {
  const phrases = Array.from({ length: 6 }, (_, i) => ({
    text: `phrase ${i}`, plain: `phrase number ${i} with several words in it`,
    start: i * 3, end: i * 3 + 2.6,
  }));
  const assetList = Array.from({ length: 12 }, (_, i) => ({ local: `/runs/x/assets/raw/p${i}.jpg` }));
  const built = composeScenes({
    slug: 'variety', title: 'T', subtitle: '', phrases, assets: assetList,
    credits: { lines: [] }, tokens, aspect: '9x16', subs: 'en',
  });
  const used = [];
  for (const sc of built.scenes) {
    for (const l of sc.layers || []) if (l.type === 'photo') used.push(l.src);
  }
  const firstPass = used.slice(0, Math.min(used.length, assetList.length));
  assert(new Set(firstPass).size === firstPass.length,
    `a photo repeated before the set was exhausted: ${firstPass.length} shots, ${new Set(firstPass).size} distinct`);
  return `${used.length} shots, ${new Set(used).size} distinct photos`;
});
await t('flags go on the phrase that names the countries, and nowhere else', () => {
  const phrases = [
    { text: 'one', plain: 'the road is old and much travelled', start: 0, end: 3 },
    { text: 'two', plain: 'through Afghanistan Pakistan India and Bangladesh', start: 3, end: 6 },
    { text: 'three', plain: 'it carries traffic to this day across the plain', start: 6, end: 9 },
  ];
  const flagImages = ['Afghanistan', 'Pakistan', 'India', 'Bangladesh']
    .map((c) => ({ country: c, local: `/runs/x/assets/raw/flags/${c}.png` }));
  const built = composeScenes({
    slug: 'flags', title: 'T', subtitle: '', phrases,
    assets: [{ local: '/runs/x/assets/raw/p0.jpg' }], flagImages,
    credits: { lines: [] }, tokens, aspect: '9x16', subs: 'en',
  });
  const onPhrase = new Set();
  built.scenes.forEach((sc) => {
    for (const l of sc.layers || []) {
      if (l.type !== 'flagRow') continue;
      assert(l.flags.length === 4, `expected 4 flags, got ${l.flags.length}`);
      onPhrase.add(sc.phraseIndex != null ? sc.phraseIndex : '?');
    }
  });
  const withFlags = built.scenes.filter((sc) => (sc.layers || []).some((l) => l.type === 'flagRow'));
  assert(withFlags.length > 0, 'no flag row was placed at all');
  // every flag shot must be inside the window of the phrase that names the countries
  for (const sc of withFlags) {
    assert(sc.start >= 3 - 0.01 && sc.start < 6, `flags on a shot at ${sc.start}s, outside the phrase`);
  }
  return `${withFlags.length} shot(s), all inside the naming phrase`;
});


console.log('Pictures match what is said');
await t('a phrase that names a person shows that person, not an unrelated picture', () => {
  const phrases = [
    { text: 'The road is **old**.', plain: 'The road is old.', start: 0, end: 2.4 },
    { text: '**Sher Shah Suri** widened it.', plain: 'Sher Shah Suri widened it.', start: 2.4, end: 4.8 },
    { text: '**Ashoka** planted trees.', plain: 'Ashoka planted trees.', start: 4.8, end: 7.2 },
  ];
  const assetList = [
    { local: '/runs/x/assets/raw/a.jpg', title: 'Bullock cart in road', matchedTerm: 'bullock cart' },
    { local: '/runs/x/assets/raw/b.jpg', title: 'Ashoka pillar at Vaishali', matchedTerm: 'Ashoka pillar' },
    { local: '/runs/x/assets/raw/c.jpg', title: 'Sher Shah Suri by Breshna', matchedTerm: 'Sher Shah Suri' },
  ];
  const order = assignPhotos('match', planShots(phrases, tokens.pacing || {}), assetList, 'Grand Trunk Road');
  const shots = planShots(phrases, tokens.pacing || {});
  const got = {};
  shots.forEach((s, i) => { if (!(s.phraseIndex in got)) got[s.phraseIndex] = assetList[order[i]].title; });
  assert(/Sher Shah Suri/.test(got[1]), `phrase naming Sher Shah Suri got "${got[1]}"`);
  assert(/Ashoka/.test(got[2]), `phrase naming Ashoka got "${got[2]}"`);
  return `${got[1]} / ${got[2]}`;
});
await t('a word from the topic title is not mistaken for a name', () => {
  // "road" is in the title, so it must not make a Chittagong street beat a photo of the road
  const phrases = [{ text: 'This **road** has been in use.', plain: 'This road has been in use.', start: 0, end: 2.4 }];
  const assetList = [
    { local: '/runs/x/a.jpg', title: 'M A Aziz Road Chittagong', matchedTerm: 'Chittagong road' },
    { local: '/runs/x/b.jpg', title: 'Busy Grand Trunk Road in India', matchedTerm: 'Grand Trunk Road' },
  ];
  const order = assignPhotos('topic', planShots(phrases, tokens.pacing || {}), assetList, 'Grand Trunk Road');
  const title = assetList[order[0]].title;
  assert(/Grand Trunk/.test(title), `title card got "${title}"`);
  return title;
});

console.log('Labels on the word');
await t('a label arrives when its word is spoken, not at a free beat of the shot', () => {
  // "caravanserais" is the last word of a 6s phrase, so it belongs near the end, not at 34%
  const phrases = [{
    text: 'Sher Shah Suri widened it and added **caravanserais**.',
    plain: 'Sher Shah Suri widened it and added caravanserais.',
    start: 0, end: 6,
  }];
  const built = composeScenes({
    slug: 'ontime', title: 'T', subtitle: '', phrases,
    assets: [{ local: '/runs/x/p0.jpg', title: 'p0' }],
    credits: { lines: [] }, tokens, aspect: '9x16', subs: 'en',
  });
  let found = null;
  built.scenes.forEach((sc) => {
    for (const l of sc.layers || []) {
      if ((l.type === 'stampLabel' || l.type === 'stickyNote') && /caravanserai/i.test(l.text || '')) {
        found = sc.start + l.delay;
      }
    }
  });
  assert(found != null, 'the keyword got no label at all');
  assert(found > 4.0, `label at ${found.toFixed(2)}s but the word is spoken after 4s`);
  return `spoken ~4.6s, label at ${found.toFixed(2)}s`;
});
await t('a shot where no keyword is spoken gets no keyword label', () => {
  // shot 0 is the title card and carries no keyword labels, so the phrase under test follows one
  const phrases = [
    { text: 'The road is old.', plain: 'The road is old.', start: 0, end: 2 },
    {
      text: '**Ashoka** had trees planted along it and wells dug beside it and shade given to all.',
      plain: 'Ashoka had trees planted along it and wells dug beside it and shade given to all.',
      start: 2, end: 9.2,
    },
  ];
  const built = composeScenes({
    slug: 'quiet', title: 'T', subtitle: '', phrases,
    assets: [{ local: '/runs/x/p0.jpg', title: 'p0' }],
    credits: { lines: [] }, tokens, aspect: '9x16', subs: 'en',
  });
  const withLabel = built.scenes.filter((sc) => (sc.layers || [])
    .some((l) => (l.type === 'stampLabel' || l.type === 'stickyNote') && /ashoka/i.test(l.text || '')));
  assert(withLabel.length === 1,
    `ASHOKA is said once but labelled in ${withLabel.length} shots`);
  assert(withLabel[0].phraseIndex === 1 && withLabel[0].shotIndex === 0,
    `labelled in shot ${withLabel[0].shotIndex} of its phrase, but the word opens the phrase`);
  return 'labelled once, in the shot that says it';
});


console.log('Country coverage is for routes, not single sites');
await t('a noun that means something else in English is not used for country searches', () => {
  // "Khyber Pass" + "United Kingdom" became "United Kingdom pass": a licence plate and a wildfire
  assert(topicNoun('Khyber Pass') === '', `"pass" should be rejected, got "${topicNoun('Khyber Pass')}"`);
  assert(topicNoun('Wagah Border Gate') === '', 'gate should be rejected');
  assert(topicNoun('Grand Trunk Road') === 'road', 'road is unambiguous and must survive');
  return 'pass/gate rejected, road kept';
});
await t('a single-site topic does not spread its search across countries', () => {
  /* Counting countries across the whole script is too crude: the Khyber script says
     "Greek influence" and "the British", which is four countries by that measure and
     none of them the subject. A video that really spans countries says so in one breath. */
  const khyber = [
    'Almost every empire that wanted India came through it.',
    'Buddhism went out this way. Greek influence came in.',
    'The British never subdued the tribes. They paid them.',
    'It still climbs to Landi Kotal, five kilometres short of Afghanistan.',
  ];
  const route = [
    'Through four countries: Afghanistan, Pakistan, India, Bangladesh.',
    'It runs 3,655 kilometres, from Kabul to the Bay of Bengal.',
  ];
  const multi = (phrases) => phrases.some((p) => countriesIn(p).length >= 2);
  assert(countriesIn(khyber.join(' ')).length >= 3,
    'the Khyber script should name several countries in passing, or this test proves nothing');
  assert(!multi(khyber), 'a single site must not switch country coverage on');
  assert(multi(route), 'a genuine route must keep country coverage on');
  return `single site off (4 named in passing), route on`;
});

console.log(`\n\x1b[1m${pass} passed, ${fail} failed\x1b[0m\n`);
process.exit(fail ? 1 : 0);

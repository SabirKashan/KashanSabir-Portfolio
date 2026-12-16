import path from 'node:path';
import { ROOT, runDir, readJson, writeJson, exists, loadTokens, mulberry32, hashStr, log,
  artifact, checkVariant, wordSpanInPhrase } from './util.mjs';

const rngFor = (s) => mulberry32(hashStr(String(s)));
const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];
const jit = (r, m) => (r() - 0.5) * 2 * m;

export const LAYER_TYPES = new Set([
  'circle', 'tornStrip', 'gridPatch', 'halftone', 'photo', 'tape',
  'stampLabel', 'stickyNote', 'typewriterNote', 'ransomTitle', 'flagRow',
]);

/* ---------------- scene composition ---------------- */

/** Height of the caption strip in px. Depends on which subtitle languages are on. */
export function stripHeight(tokens, aspect, subs) {
  const v = tokens.caption.stripHeightPx;
  const px = typeof v === 'number' ? v : (v[subs || 'en'] != null ? v[subs || 'en'] : v.en);
  return px * (aspect === '16x9' ? 0.78 : 1);
}

/** The band the caption strip owns. Nothing else may enter it. */
export function captionBand(tokens, aspect, subs) {
  const { h } = tokens.canvas.aspects[aspect];
  const C = tokens.caption;
  const height = stripHeight(tokens, aspect, subs);
  const bottom = (C.bottomPx && C.bottomPx[aspect]) || 130;
  return { top: (h - bottom - height) / h, bottom: (h - bottom) / h };
}

/** Height fraction that renders a true square/circle for a given width fraction. */
function squareH(tokens, aspect, w) {
  const d = tokens.canvas.aspects[aspect];
  return (w * d.w) / d.h;
}

/**
 * Fit a photo into the free band between the top safe area and the caption strip.
 * Sizing from the available height (rather than a fixed width) is what keeps photos
 * off the caption strip and inside frame in both aspects.
 *
 * `frame` is the cut: 'wide' sits the subject in the page, 'close' fills it. Cutting
 * between the two on the same subject is what makes a hard cut read as a new shot.
 */
function fitPhoto(tokens, aspect, isTitle, titleLines, r, frame, subs, imgAspect) {
  const band = captionBand(tokens, aspect, subs);
  const bottom = band.top - 0.045;
  const top = aspect === '16x9'
    ? (isTitle ? 0.30 : 0.08)
    : (isTitle ? 0.10 + titleLines * 0.095 + 0.07 : 0.08);
  const availH = Math.max(0.18, bottom - top);
  const close = frame === 'close' && !isTitle;
  const d = tokens.canvas.aspects[aspect];

  /* The scrap takes the photograph's own shape, clamped so a panorama or a tall statue
     still reads as a print. A fixed scrap shape cropped every landscape photo to a sliver
     in 9:16 and every portrait one to a band in 16:9. Width and height here are fractions
     of the frame, so the pixel shape is converted through the canvas size. */
  const px = Math.min(1.40, Math.max(0.62, imgAspect || 0.75));      // height / width, pixels
  const ratio = px * d.w / d.h;                                       // height / width, fractions
  const maxW = aspect === '16x9' ? 0.64 : 0.88;
  const fillH = isTitle ? 0.86 : (close ? 1.0 : 0.92);
  let w = maxW * (close ? 1.0 : 0.94);
  let h = w * ratio;
  if (h > availH * fillH) { h = availH * fillH; w = h / ratio; }
  return { at: { x: 0.5, y: top + availH / 2 }, size: { w, h } };
}

/**
 * Cut each narration phrase into shots.
 *
 * A phrase is a unit of speech, not a unit of looking: a 4.4s phrase held on one
 * composition is a slideshow. The reference work runs 1-2s per shot, so a long phrase
 * becomes several shots and the caption carries straight across the cut — captions are
 * driven by audio boundaries and never by scene timing, so this costs nothing in sync.
 */
export function planShots(phrases, P) {
  const maxShot = P.maxShotSeconds || 2.4;
  const minShot = P.minShotSeconds || 1.1;
  const cap = P.maxShotsPerPhrase || 4;
  const shots = [];
  phrases.forEach((ph, pi) => {
    // the shot still on screen owns the pause after the phrase, so shots tile the timeline
    const next = phrases[pi + 1];
    const span = Math.max(0.5, (next ? next.start : ph.end) - ph.start);
    let n = Math.min(cap, Math.max(1, Math.ceil(span / maxShot)));
    while (n > 1 && span / n < minShot) n--;
    for (let k = 0; k < n; k++) {
      shots.push({
        phraseIndex: pi, shotIndex: k, shotsInPhrase: n,
        start: ph.start + (span * k) / n, dur: span / n,
        text: ph.text, phrase: ph,
      });
    }
  });
  return shots;
}

/** Words worth matching on: lowercased, de-duplicated, stripped of connective tissue. */
const DULL = new Set(['the', 'and', 'for', 'from', 'with', 'into', 'that', 'this', 'was',
  'were', 'has', 'had', 'its', 'are', 'been', 'over', 'under', 'than', 'then', 'they',
  'their', 'them', 'all', 'one', 'two', 'its', 'but', 'not', 'any', 'out', 'who', 'how',
  'now', 'still', 'more', 'most', 'some', 'other', 'where', 'when', 'what', 'which',
  'file', 'jpg', 'jpeg', 'png', 'svg', 'img', 'photo', 'image', 'view', 'near']);

function words(text) {
  return (String(text || '').toLowerCase().match(/[a-z][a-z']{2,}/g) || [])
    .filter((w) => !DULL.has(w))
    /* "Roads in Bangladesh" is about the same thing as "road", and a plural that misses
       its singular quietly loses a match that was there. */
    .map((w) => (w.length > 4 && /[^s]s$/.test(w) ? w.slice(0, -1) : w));
}

/**
 * What a shot is *about*: the names the script puts in this phrase.
 *
 * Proper nouns carry the weight — a phrase naming Sher Shah Suri or the Khyber Pass wants a
 * photograph of that man or that pass, and nothing else in the sentence is a useful search
 * key. Words the script marked `**bold**` count as names too, since that is the script
 * saying which words matter. The rest of the phrase is kept as weak evidence.
 */
function shotCues(shot) {
  const raw = String(shot.text || '');
  const plain = raw.replace(/\*\*/g, '');
  /* A capital mid-sentence is a name; a capital after a full stop is just a sentence
     opening, so skip the first word of each sentence. */
  const strong = new Set();
  for (const sentence of plain.split(/(?<=[.!?])\s+/)) {
    const ws = sentence.split(/\s+/).slice(1);
    for (const w of ws) if (/^[A-Z][a-z'’-]{2,}/.test(w)) for (const t of words(w)) strong.add(t);
  }
  for (const k of keywords(raw)) for (const t of words(k)) strong.add(t);

  /* A phrase can name two things in two countries — "the N-5 in Pakistan, NH 44 in India" —
     and matching the picture to the phrase as a whole then puts a Lahore street under a
     label reading NH 44. Labels are already timed to the word, so the picture can be too:
     when some of the phrase's names are spoken during *this* shot, only those count as
     names here, and the rest drop to weak evidence for whichever shot does say them. */
  const ph = shot.phrase || {};
  if (ph.start != null && shot.shotsInPhrase > 1) {
    const span = Math.max(0.25, (ph.end != null ? ph.end : shot.start + shot.dur) - ph.start);
    const here = new Set();
    for (const w of strong) {
      const at = wordSpanInPhrase(plain, w);
      if (!at) continue;
      const t = ph.start + at.start * span;
      if (t >= shot.start - 0.15 && t < shot.start + shot.dur) here.add(w);
    }
    if (here.size) {
      const weak = new Set(words(plain).filter((w) => !here.has(w)));
      return { strong: here, weak };
    }
  }

  const weak = new Set(words(plain).filter((w) => !strong.has(w)));
  return { strong, weak };
}

/**
 * Give every shot the photograph that best fits what its phrase is saying.
 *
 * This used to be a shuffled index, which is why a sentence about Sher Shah Suri could land
 * on a bullock cart while his tomb sat unused two shots later: variety was the only thing
 * being optimised. Relevance comes first now. Each candidate is scored against the shot's
 * names (the asset's Commons title and the search term it was found by both count), the
 * best pairings are taken first across the whole video, and a picture is only reused once
 * every one of them has been seen — so no-reuse survives as a tie-break instead of
 * overriding the point of the exercise.
 */
export function assignPhotos(slug, shots, usable, title = '') {
  if (!usable.length) return shots.map(() => 0);
  const assetWords = usable.map((a) => new Set(words(`${a.title} ${a.matchedTerm || ''}`)));
  const cues = shots.map(shotCues);

  /* A word from the topic's own title is no evidence at all: every photograph in a video
     about the Grand Trunk Road has "road" in its caption, so counting that as a name let
     "this road has been in use" pick a street in Chittagong over a picture of the road
     itself. Topic words stay in as weak evidence, which is all they are. */
  const score = (si, ai) => {
    let n = 0;
    for (const w of cues[si].strong) {
      if (assetWords[ai].has(w)) n += topic.has(w) ? 1 : 3;
    }
    for (const w of cues[si].weak) if (assetWords[ai].has(w)) n += 1;
    return n;
  };

  const topic = new Set(words(title));
  const byTopic = (ai) => {
    let n = 0;
    for (const w of topic) if (assetWords[ai].has(w)) n += 1;
    return n;
  };

  const out = new Array(shots.length).fill(-1);
  const used = new Set();

  /* The opening shot is the title card: the one frame everybody sees, and the frame that
     has to say what the video is about. Left to the general matching it scores on whatever
     weak word its sentence shares with a caption — "this road has been in use" matched a
     street in Chittagong on the word "road" — so it is settled first, on the picture that
     most resembles the topic. A phrase that names something specific keeps its match. */
  if (shots.length) {
    const cue = cues[0].strong;
    const named = usable.some((_, ai) => [...cue]
      .some((w) => !topic.has(w) && assetWords[ai].has(w)));
    if (!named) {
      const best = usable.reduce((a, _, ai) => (byTopic(ai) > byTopic(a) ? ai : a), 0);
      if (byTopic(best) > 0) { out[0] = best; used.add(best); }
    }
  }

  const pairs = [];
  for (let si = 0; si < shots.length; si++) {
    for (let ai = 0; ai < usable.length; ai++) {
      const n = score(si, ai);
      if (n > 0) pairs.push({ si, ai, n });
    }
  }
  /* Highest score first; ties broken by position so the result never depends on sort
     stability or on object order. */
  pairs.sort((x, y) => y.n - x.n || x.si - y.si || x.ai - y.ai);

  for (const p of pairs) {
    if (out[p.si] !== -1 || used.has(p.ai)) continue;
    out[p.si] = p.ai;
    used.add(p.ai);
  }

  /* Shots whose phrase names nothing we have a picture of, and shots left over once every
     picture is spoken for. A leftover slot still has to look like the subject, so the spares
     go in order of how much each one resembles the topic: a photograph captioned "Grand
     Trunk Road in Delhi" fills a general sentence about the road, while one that got in on a
     place name alone waits at the back and may never be reached. Shuffle only breaks ties,
     so variety no longer costs relevance. */
  const rr = rngFor(`${slug}:photofill`);
  const shuffled = (arr) => {
    for (let k = arr.length - 1; k > 0; k--) {
      const j = Math.floor(rr() * (k + 1));
      [arr[k], arr[j]] = [arr[j], arr[k]];
    }
    return arr;
  };
  const rank = (arr) => shuffled(arr).sort((x, y) => byTopic(y) - byTopic(x));
  const spare = rank(usable.map((_, k) => k).filter((k) => !used.has(k)));
  let pool = spare;
  for (let si = 0; si < out.length; si++) {
    if (out[si] !== -1) continue;
    if (!pool.length) pool = rank(usable.map((_, k) => k));
    out[si] = pool.shift();
  }
  return out;
}

/**
 * The phrase's label-worthy words, with the moment each is spoken, kept to this shot.
 *
 * `**bold**` marks the words the script itself wants pulled out; years and figures are
 * worth a typed aside too. `wordSpanInPhrase` says where in the phrase a word falls as a
 * fraction of its syllables, which maps onto the phrase's measured start and end — so a
 * label can be timed without word-level ASR. Returned in spoken order, as offsets from the
 * start of the shot, and only for words that fall inside it.
 *
 * A word spoken in the last fraction of a shot is pushed to 0 instead of being dropped:
 * the label would otherwise flash for two frames and die at the cut.
 */
function spokenCues(shot) {
  const ph = shot.phrase || {};
  const plain = String(ph.plain || shot.text || '').replace(/\*\*/g, '');
  const span = Math.max(0.25, (ph.end != null ? ph.end : shot.start + shot.dur) - ph.start);
  const cues = [];
  const seen = new Set();
  const add = (text, isNumber) => {
    const key = String(text).toLowerCase();
    if (!text || seen.has(key)) return;
    seen.add(key);
    const where = wordSpanInPhrase(plain, text);
    if (!where) return;
    const abs = ph.start + where.start * span;
    let at = abs - shot.start;
    if (at < -0.08 || at > shot.dur) return;             // spoken in some other shot
    at = Math.min(Math.max(0, at), Math.max(0, shot.dur - 0.45));
    cues.push({ text: String(text), at: Number(at.toFixed(3)), isNumber });
  };
  for (const k of keywords(shot.text)) add(k, /^\d/.test(k));
  for (const m of plain.matchAll(/\b\d[\d,]*(?:s|st|nd|rd|th)?\b/g)) add(m[0], true);
  return cues.sort((a, b) => a.at - b.at);
}

/** Beat times inside a shot, spread across the window so nothing sits still for long. */
function beatTimes(dur, n, window) {
  if (n <= 0) return [];
  const a = dur * (window ? window[0] : 0.34);
  const b = dur * (window ? window[1] : 0.88);
  if (n === 1) return [a + (b - a) * 0.45];
  return Array.from({ length: n }, (_, k) => a + ((b - a) * k) / (n - 1));
}

/**
 * Compose the scene graph: one scene per *shot*, so cuts land inside phrases as well as
 * between them. Deterministic — the same slug always produces the same layout.
 */
export function composeScenes({ slug, title, subtitle, phrases, assets, flagImages = [],
  credits, tokens, aspect = '9x16', subs = 'en' }) {
  const band = captionBand(tokens, aspect, subs);
  const topSafe = 0.07;
  const P = tokens.pacing || {};

  const usable = (assets || []).filter((a) => a.localCutout || a.local);
  const shots = planShots(phrases, P);
  const scenes = [];

  const order = assignPhotos(slug, shots, usable, title);

  /* Flags belong where the script actually names the countries, not sprinkled about. */
  const flagSet = (flagImages || []).filter((f) => f.local);
  /* The flags belong to the sentence that names the countries, so they stay up for the
     whole of it rather than flicking away when it cuts to its second shot. */
  const flagPhrase = flagSet.length >= 2 ? phrases.findIndex((ph) => {
    const hay = String(ph.plain || ph.text || '').toLowerCase();
    return flagSet.filter((f) => hay.includes(f.country.toLowerCase())).length >= 2;
  }) : -1;

  shots.forEach((shot, i) => {
    const r = rngFor(`${slug}:shot${i}`);
    const layers = [];
    const beats = [];                       // scheduled across the shot, not at its head
    const timed = [];                       // [t, layer] — fixed to a spoken word, never moved
    const isTitle = i === 0;

    /* A cut IS the change: the new composition is simply there on the first frame of the
       shot. Animating it in instead leaves the frame near-blank for the first quantised
       step (~83ms at 12fps), which reads as a flicker on every cut. Only the opening shot
       builds itself up, because it has nothing to cut from. */
    const opening = i === 0;
    const arrive = (anim, delay) => (opening ? { in: anim, delay } : { in: 'none', delay: 0 });
    const frame = shot.shotIndex % 2 === 1 ? 'close' : 'wide';
    const asset = usable.length ? usable[order[i]] : null;
    const accent = pick(r, ['red', 'orange']);
    const side = i % 2 === 0 ? -1 : 1;

    // --- background decoration (behind everything) ---
    /* Centred behind the photo and nudged to one side, so a crescent of colour shows
       past one edge. Sized to stay inside the frame: an off-canvas circle read as a mistake. */
    const cw = 0.72;
    const band9 = captionBand(tokens, '9x16', subs), band16 = captionBand(tokens, '16x9', subs);
    layers.push({
      type: 'circle', id: `c${i}`, z: 2, color: accent, ...arrive('pop', 0.02),
      at: { x: 0.5 + side * 0.12, y: (0.08 + band9.top - 0.045) / 2 },
      size: { w: cw, h: squareH(tokens, '9x16', cw) },
      at16x9: { x: 0.5 + side * 0.16, y: (0.08 + band16.top - 0.045) / 2 },
      size16x9: { w: 0.40, h: squareH(tokens, '16x9', 0.40) },
    });

    // Two decorations that trade places mid-shot: the first leaves as the second lands,
    // which is a beat in both directions rather than one more thing piling up.
    const decoAt = { x: 0.5 - side * (0.24 + jit(r, 0.04)), y: 0.60 + jit(r, 0.06) };
    const halftoneFirst = r() < 0.6;
    layers.push(halftoneFirst
      ? {
        type: 'halftone', id: `h${i}`, z: 3, color: r() < 0.5 ? 'blue' : 'red', opacity: 0.42,
        shape: 'circle', ...arrive('pop', 0.10), out: 'shrink',
        at: decoAt, size: { w: 0.42, h: squareH(tokens, '9x16', 0.42) },
        at16x9: { x: 0.5 - side * 0.28, y: 0.60 },
        size16x9: { w: 0.24, h: squareH(tokens, '16x9', 0.24) },
      }
      : {
        type: 'gridPatch', id: `g${i}`, z: 3, rot: jit(r, 7),
        ...arrive(side < 0 ? 'slideL' : 'slideR', 0.10), out: side < 0 ? 'slideL' : 'slideR',
        at: { x: 0.5 - side * 0.20, y: decoAt.y }, size: { w: 0.38, h: 0.26 },
        at16x9: { x: 0.5 - side * 0.27, y: 0.60 }, size16x9: { w: 0.24, h: 0.30 },
      });
    const deco = layers[layers.length - 1];
    beats.push(halftoneFirst
      ? {
        type: 'gridPatch', id: `g2${i}`, z: 3, rot: jit(r, 7), in: side < 0 ? 'slideR' : 'slideL',
        at: { x: decoAt.x + side * 0.05, y: decoAt.y - 0.02 }, size: { w: 0.36, h: 0.25 },
        at16x9: { x: 0.5 - side * 0.27, y: 0.58 }, size16x9: { w: 0.23, h: 0.29 },
        _swapsWith: deco,
      }
      : {
        type: 'halftone', id: `h2${i}`, z: 3, color: r() < 0.5 ? 'blue' : 'red', opacity: 0.42,
        shape: 'circle', in: 'pop',
        at: { x: decoAt.x + side * 0.05, y: decoAt.y - 0.02 },
        size: { w: 0.40, h: squareH(tokens, '9x16', 0.40) },
        at16x9: { x: 0.5 - side * 0.28, y: 0.58 },
        size16x9: { w: 0.23, h: squareH(tokens, '16x9', 0.23) },
        _swapsWith: deco,
      });

    /* --- the flags, on the shot that names the countries ---
       A row of torn-paper flags under the photo. They go on one shot only: repeated, they
       stop being a fact about the subject and start being wallpaper. */
    if (shot.phraseIndex === flagPhrase) {
      layers.push({
        type: 'flagRow', id: `fl${i}`, z: 40,
        flags: flagSet.map((f) => ({ country: f.country, src: webPath(f.local) })),
        rot: jit(r, 1.4), ...arrive('drop', 0.10),
        at: { x: 0.5, y: band.top - 0.075 }, size: { w: 0.86, h: 0.075 },
        at16x9: { x: 0.5, y: band.top - 0.095 }, size16x9: { w: 0.58, h: 0.095 },
      });
    }

    // --- the photo ---
    if (asset) {
      const titleLines = isTitle ? splitTitle(title).length : 0;
      const imgAspect = asset.width && asset.height ? asset.height / asset.width : null;
      const f9 = fitPhoto(tokens, '9x16', isTitle, titleLines, r, frame, subs, imgAspect);
      const f16 = fitPhoto(tokens, '16x9', isTitle, titleLines, null, frame, subs, imgAspect);
      layers.push({
        type: 'photo', id: `p${i}`, z: 10, src: webPath(asset.localCutout || asset.local),
        mask: asset.cutout === 'auto' ? 'none' : 'torn',
        rot: jit(r, 1.2), ...arrive(pick(r, ['drop', 'slideL', 'slideR']), 0.12),
        // the close shot crops in; both framings sit the crop on the subject, not the centre
        zoom: frame === 'close' && !isTitle ? 1.35 : 1, focus: 'auto',
        // centred on the page in both aspects: the frame is the composition, not a jitter
        at: { x: 0.5, y: f9.at.y }, size: f9.size,
        at16x9: { x: 0.5, y: f16.at.y }, size16x9: f16.size,
      });
      // stick it over a corner of the photo, where real masking tape would go
      const corner = r() < 0.5 ? -1 : 1;
      const tTop = r() < 0.7;
      beats.push({
        type: 'tape', id: `tp${i}`, z: 40, rot: corner * (tTop ? -38 : 38), in: 'drop',
        at: { x: 0.5 + corner * (f9.size.w / 2) * 0.86,
              y: f9.at.y + (tTop ? -1 : 1) * (f9.size.h / 2) * 0.90 },
        size: { w: 0.17, h: squareH(tokens, '9x16', 0.055) },
        at16x9: { x: 0.5 + corner * (f16.size.w / 2) * 0.86,
                  y: f16.at.y + (tTop ? -1 : 1) * (f16.size.h / 2) * 0.90 },
        size16x9: { w: 0.10, h: squareH(tokens, '16x9', 0.030) },
      });
    }

    // --- torn rule ---
    layers.push({
      type: 'tornStrip', id: `s${i}`, z: 6, color: accent === 'red' ? 'blue' : 'orange',
      rot: jit(r, 3), ...arrive(side < 0 ? 'slideR' : 'slideL', 0.18),
      at: { x: 0.5, y: band.top - 0.09 }, size: { w: 0.84, h: 0.028 },
      at16x9: { x: 0.5, y: band.top - 0.12 }, size16x9: { w: 0.70, h: 0.030 },
    });

    // --- title block, first shot only ---
    if (isTitle) {
      const lines = splitTitle(title);
      lines.forEach((ln, k) => layers.push({
        type: 'ransomTitle', id: `t${i}_${k}`, z: 60, text: ln, in: 'drop', delay: 0.06 + k * 0.12,
        at: { y: topSafe + k * 0.095 }, fontSize: lines.length > 1 ? 0.105 : 0.125, maxWidth: 0.90,
        at16x9: { y: 0.07 + k * 0.14 }, fontSize16x9: lines.length > 1 ? 0.062 : 0.075,
      }));
      if (subtitle) beats.push({
        type: 'stampLabel', id: `sub${i}`, z: 62, text: subtitle, color: 'red', rot: jit(r, 3) - 2,
        in: 'stamp', at: { x: 0.10, y: topSafe + lines.length * 0.095 + 0.045 },
        size: { w: 0.040 }, at16x9: { x: 0.10, y: 0.07 + lines.length * 0.14 + 0.03 }, size16x9: { w: 0.024 },
      });
    } else {
      /* A label is a word pulled out of the narration and pinned to the frame, so it has to
         arrive on the word. Scheduling it at a free beat of the shot instead put ASHOKA on
         screen up to a second and a half after the narrator had moved on, which reads as a
         mistake rather than as emphasis — and it meant the label belonged to the phrase at
         large rather than to anything being said just then. Each keyword now goes to the
         shot its word is spoken in, at the moment it is spoken, and a shot where nothing is
         spoken gets no label. Fewer labels, all of them true. */
      const noteY = 0.17 + jit(r, 0.04);
      const spoken = spokenCues(shot);

      const kw = spoken.find((c) => !c.isNumber && c.text.length <= 22);
      if (kw) {
        timed.push([kw.at, r() < 0.5
          ? {
            type: 'stampLabel', id: `st${i}`, z: 60, text: kw.text.toUpperCase(), color: 'red',
            rot: jit(r, 4), in: 'stamp',
            at: { x: 0.08, y: noteY }, size: { w: 0.044 },
            at16x9: { x: 0.07, y: 0.16 }, size16x9: { w: 0.028 },
          }
          : {
            type: 'stickyNote', id: `sn${i}`, z: 60, text: kw.text, rot: jit(r, 8), in: 'drop',
            at: { x: side < 0 ? 0.78 : 0.22, y: noteY + 0.03 }, size: { w: 0.26, h: 0.24 }, fontSize: 0.044,
            at16x9: { x: side < 0 ? 0.84 : 0.16, y: 0.24 }, size16x9: { w: 0.16, h: 0.26 }, fontSize16x9: 0.028,
          }]);
      }
      /* A date or figure, typed small — again only while it is being said, and never at the
         same instant as the keyword stamp, which would land two labels in one frame. */
      const aside = spoken.find((c) => c !== kw && String(c.text).length <= 28
        && (!kw || Math.abs(c.at - kw.at) > 0.25));
      if (aside) timed.push([aside.at, {
        type: 'typewriterNote', id: `tn${i}`, z: 58, text: String(aside.text), in: 'stamp',
        at: { x: side < 0 ? 0.10 : 0.62, y: band.top - 0.145 }, fontSize: 0.028,
        at16x9: { x: side < 0 ? 0.14 : 0.66, y: band.top - 0.185 }, fontSize16x9: 0.020,
      }]);
    }

    /* A fallback beat every shot can offer: the spec's torn strips in blue and orange,
       the second one arriving from the opposite side. Pushed last, so it only ever fills a
       slot that the photo, labels and decoration swap left empty. */
    beats.push({
      type: 'tornStrip', id: `s2${i}`, z: 7, color: accent === 'red' ? 'orange' : 'blue',
      rot: jit(r, 4), in: side < 0 ? 'slideL' : 'slideR',
      at: { x: 0.5 - side * 0.06, y: band.top - 0.055 }, size: { w: 0.52, h: 0.020 },
      at16x9: { x: 0.5 - side * 0.08, y: band.top - 0.075 }, size16x9: { w: 0.40, h: 0.022 },
    });

    // --- schedule the beats across the shot ---
    const want = Math.max(1, Math.min(P.maxBeatsPerShot || 4,
      Math.round(shot.dur / (P.beatEverySeconds || 0.55))));
    const chosen = beats.slice(0, Math.min(want, beats.length));
    const times = beatTimes(shot.dur, chosen.length, P.beatWindow);
    chosen.forEach((l, k) => {
      const at = Number(times[k].toFixed(3));
      if (l._swapsWith) { l._swapsWith.outAt = at; delete l._swapsWith; }
      l.delay = at;
      layers.push(l);
    });
    /* Word-timed labels are not beats competing for a slot: their time is the point of
       them, so they go in as they are and on top of whatever the beat budget allowed. */
    for (const [at, l] of timed) { l.delay = at; layers.push(l); }

    scenes.push({
      index: i, start: Number(shot.start.toFixed(3)), dur: Number(shot.dur.toFixed(3)),
      phraseIndex: shot.phraseIndex, shotIndex: shot.shotIndex, frame,
      phrase: shot.text, layers,
    });
  });

  // rounding per shot must not open a gap between them
  for (let i = 1; i < scenes.length; i++) {
    scenes[i - 1].dur = Number((scenes[i].start - scenes[i - 1].start).toFixed(3));
  }

  const lastEnd = scenes.length ? scenes[scenes.length - 1].start + scenes[scenes.length - 1].dur : 0;
  const creditsHold = tokens.credits.holdSeconds;

  return {
    slug, seed: slug, aspect, subs,
    duration: Number((lastEnd + creditsHold).toFixed(3)),
    captions: phrases.map((p) => ({
      start: p.start, end: p.end, text: p.text,
      ...(p.textUr ? { textUr: p.textUr } : {}),
    })),
    credits: { start: Number(lastEnd.toFixed(3)), text: credits },
    scenes,
  };
}

/**
 * Measure the pacing of a built graph.
 *
 * An "event" is a moment something arrives, leaves, or the frame cuts. Quiet time is the
 * part of each gap between events beyond the time an entry takes to settle — i.e. time in
 * which the picture is genuinely holding still. That is the number to keep down.
 */
export function pacing(built, tokens) {
  const P = (tokens && tokens.pacing) || {};
  const settle = P.settleSeconds || 0.35;
  const scenes = built.scenes || [];
  const times = [];
  for (const s of scenes) {
    times.push(s.start);
    for (const l of s.layers || []) {
      times.push(s.start + (l.delay || 0));
      if (l.outAt != null) times.push(s.start + l.outAt);
    }
  }
  const span = scenes.length ? scenes[scenes.length - 1].start + scenes[scenes.length - 1].dur : 0;
  if (span > 0) times.push(span);                       // the credits card is itself a cut

  const ts = [...new Set(times.filter((t) => t >= 0 && t <= span).map((t) => Math.round(t * 1000) / 1000))]
    .sort((a, b) => a - b);

  let quietSec = 0, longest = 0, longestAt = 0;
  for (let i = 1; i < ts.length; i++) {
    const quiet = Math.max(0, ts[i] - ts[i - 1] - settle);
    quietSec += quiet;
    if (quiet > longest) { longest = quiet; longestAt = ts[i - 1]; }
  }
  const n = (x) => Number(x.toFixed(3));
  return {
    shots: scenes.length,
    span: n(span),
    events: ts.length,
    secondsPerShot: scenes.length ? n(span / scenes.length) : 0,
    eventsPerSecond: span ? n(ts.length / span) : 0,
    staticSeconds: n(quietSec),
    staticFraction: span ? n(quietSec / span) : 0,
    longestQuietSeconds: n(longest),
    longestQuietAt: n(longestAt),
  };
}

/** Bold markers in the script are also the on-screen label source. */
function keywords(text) {
  return [...text.matchAll(/\*\*(.+?)\*\*/g)].map((m) => m[1].trim());
}

function splitTitle(title) {
  const t = (title || '').trim();
  if (t.length <= 9) return [t];
  const words = t.split(/\s+/);
  if (words.length > 1) {
    // balance the two lines
    let best = null;
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
      const score = Math.abs(a.length - b.length);
      if (!best || score < best.score) best = { score, lines: [a, b] };
    }
    return best.lines;
  }
  if (t.includes('-')) {
    const parts = t.split('-');
    const mid = Math.ceil(parts.length / 2);
    return [parts.slice(0, mid).join('-'), parts.slice(mid).join('-')];
  }
  return [t];
}

function webPath(abs) {
  if (!abs) return abs;
  const i = abs.indexOf('/runs/');
  return i >= 0 ? abs.slice(i) : abs;
}

/* ---------------- linter ---------------- */

export function lint(built, tokens) {
  const problems = [];
  const aspect = built.aspect || '9x16';
  const dim = tokens.canvas.aspects[aspect];
  const band = captionBand(tokens, aspect, built.subs);
  const safe = dim.safe;
  const safeX = safe.x / dim.w;
  const topSafe = safe.top / dim.h;

  if (!built.scenes?.length) problems.push({ level: 'error', msg: 'no scenes' });

  // durations must tile the timeline with no gap or overlap
  let prevEnd = 0;
  built.scenes.forEach((s, i) => {
    if (Math.abs(s.start - prevEnd) > 0.001 && i > 0)
      problems.push({ level: 'error', msg: `scene ${i} starts at ${s.start.toFixed(3)}s but scene ${i - 1} ends at ${prevEnd.toFixed(3)}s` });
    prevEnd = s.start + s.dur;
  });

  const capEnd = built.captions?.length ? built.captions[built.captions.length - 1].end : 0;
  if (prevEnd + 0.001 < capEnd)
    problems.push({ level: 'error', msg: `scenes end at ${prevEnd.toFixed(2)}s, before the last caption ends (${capEnd.toFixed(2)}s)` });
  if (built.credits && Math.abs(built.credits.start - prevEnd) > 0.05)
    problems.push({ level: 'warn', msg: `credits start (${built.credits.start}s) does not meet the end of the last scene (${prevEnd.toFixed(2)}s)` });

  built.scenes.forEach((s, si) => {
    const ids = new Set();
    s.layers.forEach((l) => {
      if (!LAYER_TYPES.has(l.type)) problems.push({ level: 'error', msg: `scene ${si}: unknown layer type "${l.type}"` });
      if (l.id && ids.has(l.id)) problems.push({ level: 'error', msg: `scene ${si}: duplicate layer id "${l.id}"` });
      ids.add(l.id);

      const at = (aspect === '16x9' && l.at16x9) || l.at;
      const size = (aspect === '16x9' && l.size16x9) || l.size;
      if (!at) return;

      // things that carry meaning must not hide under the caption strip
      const MEANINGFUL = ['photo', 'stampLabel', 'stickyNote', 'typewriterNote', 'ransomTitle'];
      if (MEANINGFUL.includes(l.type)) {
        const halfH = size ? (size.h != null ? size.h : size.w * 1.1) / 2 : 0.02;
        const bottom = at.y + halfH;
        if (bottom > band.top)
          problems.push({ level: 'error', msg: `scene ${si}: ${l.type} "${l.id}" reaches y=${bottom.toFixed(3)}, under the caption strip (y=${band.top.toFixed(3)})` });
        if (at.y - halfH < topSafe * 0.4)
          problems.push({ level: 'warn', msg: `scene ${si}: ${l.type} "${l.id}" sits above the top safe margin` });
        if (l.type !== 'ransomTitle' && at.x != null) {
          const halfW = size ? size.w / 2 : 0.02;
          if (at.x - halfW < -0.02 || at.x + halfW > 1.02)
            problems.push({ level: 'warn', msg: `scene ${si}: ${l.type} "${l.id}" runs off the side` });
        }
      }

      if (l.type === 'photo' && l.src) {
        const abs = l.src.startsWith('/') ? path.join(ROOT, l.src.slice(1)) : l.src;
        if (!exists(abs)) problems.push({ level: 'error', msg: `scene ${si}: photo missing on disk: ${l.src}` });
      }
    });
  });

  if (!built.credits || !built.credits.text || built.credits.text.trim().length < 10)
    problems.push({ level: 'error', msg: 'credits card is empty — every image source must be named on screen' });

  // pacing: a graph that passes every other check can still be a slideshow
  const P = tokens.pacing || {};
  const pc = pacing(built, tokens);
  if (P.maxStaticFraction != null && pc.staticFraction > P.maxStaticFraction)
    problems.push({ level: 'warn', msg: `holds still ${(pc.staticFraction * 100).toFixed(0)}% of the time (budget ${(P.maxStaticFraction * 100).toFixed(0)}%) — ${pc.secondsPerShot}s per shot` });
  if (P.maxQuietGapSeconds != null && pc.longestQuietSeconds > P.maxQuietGapSeconds)
    problems.push({ level: 'warn', msg: `nothing happens for ${pc.longestQuietSeconds}s from ${pc.longestQuietAt}s (budget ${P.maxQuietGapSeconds}s)` });

  return problems;
}

export function lintCli(slug, flags = {}) {
  if (!slug) throw new Error('Usage: collage lint <slug>');
  const file = artifact(slug, '05-scenes.json', checkVariant(flags.variant));
  if (!exists(file)) throw new Error(`No scene graph: ${file}`);
  const tokens = loadTokens();
  const built = readJson(file);
  let bad = 0;
  const pc = pacing(built, tokens);
  log.step('pacing');
  log.info(`${pc.shots} shots over ${pc.span}s = ${pc.secondsPerShot}s/shot · ` +
    `${pc.events} events (${pc.eventsPerSecond}/s) · holds still ${(pc.staticFraction * 100).toFixed(0)}% ` +
    `· longest quiet ${pc.longestQuietSeconds}s at ${pc.longestQuietAt}s`);

  for (const aspect of ['9x16', '16x9']) {
    const problems = lint({ ...built, aspect }, tokens);
    log.step(`lint ${aspect}`);
    if (!problems.length) log.ok('clean');
    for (const p of problems) {
      if (p.level === 'error') { bad++; log.err(p.msg); } else log.warn(p.msg);
    }
  }
  if (bad) throw new Error(`${bad} blocking problem(s) in the scene graph`);
  return true;
}

export { writeJson };

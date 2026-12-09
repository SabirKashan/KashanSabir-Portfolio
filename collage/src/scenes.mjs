import path from 'node:path';
import { ROOT, runDir, readJson, writeJson, exists, loadTokens, mulberry32, hashStr, log } from './util.mjs';

const rngFor = (s) => mulberry32(hashStr(String(s)));
const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];
const jit = (r, m) => (r() - 0.5) * 2 * m;

export const LAYER_TYPES = new Set([
  'circle', 'tornStrip', 'gridPatch', 'halftone', 'photo', 'tape',
  'stampLabel', 'stickyNote', 'typewriterNote', 'ransomTitle',
]);

/* ---------------- scene composition ---------------- */

/** The band the caption strip owns. Nothing else may enter it. */
export function captionBand(tokens, aspect) {
  const { h } = tokens.canvas.aspects[aspect];
  const C = tokens.caption;
  const height = C.stripHeightPx * (aspect === '16x9' ? 0.78 : 1);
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
 */
function fitPhoto(tokens, aspect, isTitle, titleLines, r) {
  const band = captionBand(tokens, aspect);
  const bottom = band.top - 0.035;
  const top = aspect === '16x9'
    ? (isTitle ? 0.30 : 0.10)
    : (isTitle ? 0.10 + titleLines * 0.095 + 0.07 : 0.095);
  const availH = Math.max(0.18, bottom - top);
  const ratio = 1.18;                                   // photo is taller than wide
  const maxW = aspect === '16x9' ? 0.42 : 0.66;
  let h = Math.min(availH, isTitle ? availH * 0.80 : availH * 0.84);
  let w = h / ratio;
  if (w > maxW) { w = maxW; h = w * ratio; }
  w *= 0.96 + (r ? r() * 0.06 : 0.02);
  h = w * ratio;
  return { at: { x: 0.5, y: top + availH / 2 }, size: { w, h } };
}

/**
 * Compose the scene graph: one scene per narration phrase, so every cut lands on a word.
 * Deterministic — the same slug always produces the same layout.
 */
export function composeScenes({ slug, title, subtitle, phrases, assets, credits, tokens, aspect = '9x16' }) {
  const band = captionBand(tokens, aspect);
  const topSafe = 0.07;

  const usable = (assets || []).filter((a) => a.localCutout || a.local);
  const scenes = [];

  phrases.forEach((ph, i) => {
    const r = rngFor(`${slug}:scene${i}`);
    const layers = [];
    const isTitle = i === 0;
    const asset = usable.length ? usable[i % usable.length] : null;
    const accent = pick(r, ['red', 'orange']);
    const side = i % 2 === 0 ? -1 : 1;

    // --- background decoration (behind everything) ---
    const cw = 0.80 + jit(r, 0.08);
    layers.push({
      type: 'circle', id: `c${i}`, z: 2, color: accent, in: 'pop', delay: 0.02,
      at: { x: 0.5 + side * (0.20 + jit(r, 0.05)), y: 0.44 + jit(r, 0.05) },
      size: { w: cw, h: squareH(tokens, '9x16', cw) },
      at16x9: { x: 0.5 + side * 0.22, y: 0.46 },
      size16x9: { w: 0.46, h: squareH(tokens, '16x9', 0.46) },
    });

    if (r() < 0.6) {
      layers.push({
        type: 'halftone', id: `h${i}`, z: 3, color: r() < 0.5 ? 'blue' : 'red', opacity: 0.42,
        shape: 'circle', in: 'pop', delay: 0.10,
        at: { x: 0.5 - side * (0.26 + jit(r, 0.04)), y: 0.60 + jit(r, 0.06) },
        size: { w: 0.42, h: squareH(tokens, '9x16', 0.42) },
        at16x9: { x: 0.5 - side * 0.28, y: 0.60 },
        size16x9: { w: 0.24, h: squareH(tokens, '16x9', 0.24) },
      });
    } else {
      layers.push({
        type: 'gridPatch', id: `g${i}`, z: 3, rot: jit(r, 7), in: side < 0 ? 'slideL' : 'slideR', delay: 0.10,
        at: { x: 0.5 - side * 0.20, y: 0.60 + jit(r, 0.06) }, size: { w: 0.38, h: 0.26 },
        at16x9: { x: 0.5 - side * 0.27, y: 0.60 }, size16x9: { w: 0.24, h: 0.30 },
      });
    }

    // --- the photo ---
    if (asset) {
      const titleLines = isTitle ? splitTitle(title).length : 0;
      const f9 = fitPhoto(tokens, '9x16', isTitle, titleLines, r);
      const f16 = fitPhoto(tokens, '16x9', isTitle, titleLines, null);
      layers.push({
        type: 'photo', id: `p${i}`, z: 10, src: webPath(asset.localCutout || asset.local),
        mask: asset.cutout === 'auto' ? 'none' : 'torn',
        rot: jit(r, 3.5), in: pick(r, ['drop', 'slideL', 'slideR']), delay: 0.12,
        at: { x: 0.5 + jit(r, 0.04), y: f9.at.y }, size: f9.size,
        at16x9: { x: 0.5 + jit(r, 0.05), y: f16.at.y }, size16x9: f16.size,
      });
      if (r() < 0.6) {
        // stick it over a corner of the photo, where real masking tape would go
        const corner = r() < 0.5 ? -1 : 1;
        const top = r() < 0.7;
        layers.push({
          type: 'tape', id: `tp${i}`, z: 40, rot: corner * (top ? -38 : 38), in: 'none', delay: 0.30,
          at: { x: 0.5 + corner * (f9.size.w / 2) * 0.86,
                y: f9.at.y + (top ? -1 : 1) * (f9.size.h / 2) * 0.90 },
          size: { w: 0.17, h: squareH(tokens, '9x16', 0.055) },
          at16x9: { x: 0.5 + corner * (f16.size.w / 2) * 0.86,
                    y: f16.at.y + (top ? -1 : 1) * (f16.size.h / 2) * 0.90 },
          size16x9: { w: 0.10, h: squareH(tokens, '16x9', 0.030) },
        });
      }
    }

    // --- torn rule ---
    layers.push({
      type: 'tornStrip', id: `s${i}`, z: 6, color: accent === 'red' ? 'blue' : 'orange',
      rot: jit(r, 3), in: side < 0 ? 'slideR' : 'slideL', delay: 0.22,
      at: { x: 0.5, y: band.top - 0.09 }, size: { w: 0.84, h: 0.028 },
      at16x9: { x: 0.5, y: band.top - 0.12 }, size16x9: { w: 0.70, h: 0.030 },
    });

    // --- title block, first scene only ---
    if (isTitle) {
      const lines = splitTitle(title);
      lines.forEach((ln, k) => layers.push({
        type: 'ransomTitle', id: `t${i}_${k}`, z: 60, text: ln, in: 'drop', delay: 0.06 + k * 0.12,
        at: { y: topSafe + k * 0.095 }, fontSize: lines.length > 1 ? 0.105 : 0.125, maxWidth: 0.90,
        at16x9: { y: 0.07 + k * 0.14 }, fontSize16x9: lines.length > 1 ? 0.062 : 0.075,
      }));
      if (subtitle) layers.push({
        type: 'stampLabel', id: `sub${i}`, z: 62, text: subtitle, color: 'red', rot: jit(r, 3) - 2,
        in: 'stamp', delay: 0.42, at: { x: 0.10, y: topSafe + lines.length * 0.095 + 0.045 },
        size: { w: 0.040 }, at16x9: { x: 0.10, y: 0.07 + lines.length * 0.14 + 0.03 }, size16x9: { w: 0.024 },
      });
    } else {
      // --- one label per scene, drawn from the phrase's own keywords ---
      const kw = keywords(ph.text)[0];
      const noteY = 0.17 + jit(r, 0.04);
      if (kw && kw.length <= 22) {
        if (r() < 0.5) layers.push({
          type: 'stampLabel', id: `st${i}`, z: 60, text: kw.toUpperCase(), color: 'red',
          rot: jit(r, 4), in: 'stamp', delay: 0.34,
          at: { x: 0.08, y: noteY }, size: { w: 0.044 },
          at16x9: { x: 0.07, y: 0.16 }, size16x9: { w: 0.028 },
        });
        else layers.push({
          type: 'stickyNote', id: `sn${i}`, z: 60, text: kw, rot: jit(r, 8), in: 'drop', delay: 0.34,
          at: { x: side < 0 ? 0.78 : 0.22, y: noteY + 0.03 }, size: { w: 0.26, h: 0.24 }, fontSize: 0.044,
          at16x9: { x: side < 0 ? 0.84 : 0.16, y: 0.24 }, size16x9: { w: 0.16, h: 0.26 }, fontSize16x9: 0.028,
        });
      }
    }

    // A scene runs until the next phrase begins, so the pause between phrases belongs to
    // the scene that is still on screen. Scenes then tile the timeline with no gaps.
    const next = phrases[i + 1];
    const end = next ? next.start : ph.end;
    scenes.push({
      index: i, start: ph.start, dur: Math.max(0.5, end - ph.start),
      phrase: ph.text, layers,
    });
  });

  const lastEnd = scenes.length ? scenes[scenes.length - 1].start + scenes[scenes.length - 1].dur : 0;
  const creditsHold = tokens.credits.holdSeconds;

  return {
    slug, seed: slug, aspect,
    duration: Number((lastEnd + creditsHold).toFixed(3)),
    captions: phrases.map((p) => ({ start: p.start, end: p.end, text: p.text })),
    credits: { start: Number(lastEnd.toFixed(3)), text: credits },
    scenes,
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
  const band = captionBand(tokens, aspect);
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

  return problems;
}

export function lintCli(slug) {
  if (!slug) throw new Error('Usage: collage lint <slug>');
  const file = path.join(runDir(slug), '05-scenes.json');
  if (!exists(file)) throw new Error(`No scene graph: ${file}`);
  const tokens = loadTokens();
  const built = readJson(file);
  let bad = 0;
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

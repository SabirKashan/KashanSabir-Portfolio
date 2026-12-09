/* collage render engine.
 *
 * HARD RULE: no CSS animations, no transitions, no requestAnimationFrame.
 * Every animated property is computed from t by seek(t) and written as an inline style,
 * so frame N is byte-identical on every run and on every machine.
 */
(function () {
  'use strict';

  /* ---------- deterministic randomness (mirrors src/util.mjs exactly) ---------- */
  function mulberry32(a) {
    a = a >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(s) {
    let h = 2166136261 >>> 0;
    s = String(s);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  const rngFor = (seed) => mulberry32(hashStr(seed));
  const pick = (rnd, arr) => arr[Math.floor(rnd() * arr.length) % arr.length];

  /* ---------- easing ---------- */
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3);
  function easeOutBack(x, s) {
    s = s === undefined ? 1.70158 : s;
    const c = s + 1;
    return 1 + c * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2);
  }

  /* ---------- colour ---------- */
  function srgbToLin(c) { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  function luminance(hex) {
    const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    if (!m) return 0;
    const [r, g, b] = [1, 2, 3].map((i) => srgbToLin(parseInt(m[i], 16)));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  function contrast(a, b) {
    const la = luminance(a), lb = luminance(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }

  /* ---------- torn paper edge: a seeded jagged rect, inset so jitter stays in bounds ---------- */
  function tornPath(w, h, rnd, amp, segPer100) {
    amp = amp || 7;
    const segX = Math.max(6, Math.round((w / 100) * (segPer100 || 3)));
    const segY = Math.max(6, Math.round((h / 100) * (segPer100 || 3)));
    const j = () => (rnd() - 0.5) * 2 * amp;
    const p = [];
    for (let i = 0; i <= segX; i++) p.push([amp + ((w - 2 * amp) * i) / segX, amp + j()]);
    for (let i = 1; i <= segY; i++) p.push([w - amp + j(), amp + ((h - 2 * amp) * i) / segY]);
    for (let i = segX - 1; i >= 0; i--) p.push([amp + ((w - 2 * amp) * i) / segX, h - amp + j()]);
    for (let i = segY - 1; i >= 1; i--) p.push([amp + j(), amp + ((h - 2 * amp) * i) / segY]);
    return 'path("M' + p.map((q) => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('L') + 'Z")';
  }

  /** Torn edge for elements whose pixel size is decided by their content (stamps, labels). */
  function tornPolygonPct(rnd, ampX, ampY, seg) {
    ampX = ampX || 2.2; ampY = ampY || 6; seg = seg || 7;
    const jx = () => (rnd() - 0.5) * 2 * ampX, jy = () => (rnd() - 0.5) * 2 * ampY;
    const p = [];
    for (let i = 0; i <= seg; i++) p.push([(100 * i) / seg, Math.max(0, ampY + jy())]);
    for (let i = 1; i <= 2; i++)   p.push([Math.min(100, 100 - ampX + jx()), (100 * i) / 3]);
    for (let i = seg; i >= 0; i--) p.push([(100 * i) / seg, Math.min(100, 100 - ampY + jy())]);
    for (let i = 2; i >= 1; i--)   p.push([Math.max(0, ampX + jx()), (100 * i) / 3]);
    return 'polygon(' + p.map((q) => q[0].toFixed(1) + '% ' + q[1].toFixed(1) + '%').join(',') + ')';
  }

  /* ---------- paper texture, rasterised ONCE ----------
     A full-frame SVG filter re-evaluated every frame would dominate render time, so the
     crumple is generated here as a bitmap and reused as a plain background-image. */
  function makePaperTexture(w, h, seed, pal) {
    const SC = 4; // generate at quarter res and let the GPU upscale — invisible, 16x cheaper
    const cw = Math.ceil(w / SC), ch = Math.ceil(h / SC);
    const cv = document.createElement('canvas');
    cv.width = cw; cv.height = ch;
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(cw, ch);
    const rnd = rngFor(seed + ':paper');

    // value-noise lattice
    const GS = 10;
    const gw = Math.ceil(cw / GS) + 2, gh = Math.ceil(ch / GS) + 2;
    const grid = new Float32Array(gw * gh);
    for (let i = 0; i < grid.length; i++) grid[i] = rnd();
    const sm = (x) => x * x * (3 - 2 * x);
    function noise(x, y) {
      const gx = x / GS, gy = y / GS;
      const x0 = Math.floor(gx), y0 = Math.floor(gy);
      const fx = sm(gx - x0), fy = sm(gy - y0);
      const g = (a, b) => grid[Math.min(gh - 1, b) * gw + Math.min(gw - 1, a)];
      const a = g(x0, y0), b = g(x0 + 1, y0), c = g(x0, y0 + 1), d = g(x0 + 1, y0 + 1);
      return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
    }
    function fbm(x, y) {
      let v = 0, amp = 0.5, fx = 1;
      for (let o = 0; o < 4; o++) { v += amp * noise(x * fx, y * fx); amp *= 0.5; fx *= 2.1; }
      return v;
    }
    const hx = (c) => { const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(c); return [parseInt(m[1],16),parseInt(m[2],16),parseInt(m[3],16)]; };
    const warm = hx(pal.paperWarm), deep = hx(pal.paperDeep);
    const cx = cw / 2, cy = ch / 2, maxR = Math.hypot(cx, cy);

    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        const n = fbm(x, y);                       // 0..1 crumple field
        const crease = Math.pow(Math.abs(n - 0.5) * 2, 1.6); // ridges where the paper folds
        let k = 0.26 + 0.74 * (1 - crease);
        const vign = 1 - 0.30 * Math.pow(Math.hypot(x - cx, y - cy) / maxR, 2.1);
        const grain = (rnd() - 0.5) * 0.055;
        const i = (y * cw + x) * 4;
        for (let c = 0; c < 3; c++) {
          const v = (deep[c] + (warm[c] - deep[c]) * k) * vign * (1 + grain);
          img.data[i + c] = Math.max(0, Math.min(255, v));
        }
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return cv.toDataURL('image/png');
  }

  /* ---------- state ---------- */
  let CFG = null, TOK = null, PAL = null, MOT = null, W = 0, H = 0;
  const layerIndex = [];   // {el, spec, scene}
  const sceneEls = [];
  let capStrip = null, capText = null, capInner = null, capInnerUr = null,
      faceCamEl = null, faceFrames = null, creditsEl = null;
  let SUBS = 'en';   // 'en' | 'ur' | 'both'
  const capFit = new Map();   // phrase text -> font size px, measured once at init
  const capFitUr = new Map();

  const px = (v) => v.toFixed(2) + 'px';
  const asX = (v) => v * W;
  const asY = (v) => v * H;

  /** Per-aspect override: a layer may carry `at16x9` / `size16x9` etc. */
  function resolve(spec, key) {
    const k = key + (CFG.aspect === '16x9' ? '16x9' : '');
    return spec[k] !== undefined ? spec[k] : spec[key];
  }

  /* ---------- builders ---------- */

  function elLayer(spec, scene) {
    const el = document.createElement('div');
    el.className = 'layer';
    el.dataset.id = spec.id || '';
    el.style.zIndex = String(spec.z == null ? 10 : spec.z);
    const size = resolve(spec, 'size') || { w: 0.4, h: 0.4 };
    const at = resolve(spec, 'at') || { x: 0.5, y: 0.5 };
    const w = asX(size.w), h = size.h != null ? asY(size.h) : asX(size.w);
    el.style.width = px(w); el.style.height = px(h);
    el.style.left = px(asX(at.x) - w / 2);
    el.style.top = px(asY(at.y) - h / 2);
    el._w = w; el._h = h;
    return el;
  }

  function addShadow(el, s) {
    el.style.filter = `drop-shadow(${s.shadowDx}px ${s.shadowDy}px ${s.shadowBlur}px rgba(28,26,23,${s.shadowAlpha}))`;
  }

  /* ---------- where is the subject? ----------
     A tall scrap crops a landscape photo on the sides and a wide one crops it top and
     bottom; cropping to the geometric centre is how a shot ends up being all sky. There
     is no segmentation here and none is needed: detail is where the gradient is, so the
     energy centroid of a 48px thumbnail puts the crop on the building rather than the
     haze above it. Measured once from pixels we already decoded, so it stays deterministic. */
  function focusOf(img) {
    const N = 48, mid = { x: 0.5, y: 0.5 };
    try {
      const c = document.createElement('canvas');
      c.width = N; c.height = N;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, N, N);
      const d = g.getImageData(0, 0, N, N).data;
      const lum = new Float32Array(N * N);
      for (let i = 0; i < N * N; i++)
        lum[i] = (d[i * 4] * 0.2126 + d[i * 4 + 1] * 0.7152 + d[i * 4 + 2] * 0.0722) / 255;
      let sx = 0, sy = 0, sw = 0;
      for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
        const i = y * N + x;
        const gx = lum[i + 1] - lum[i - 1], gy = lum[i + N] - lum[i - N];
        const e = Math.sqrt(gx * gx + gy * gy);
        sx += x * e; sy += y * e; sw += e;
      }
      if (sw < 1e-6) return mid;
      const cl = (v) => Math.min(0.78, Math.max(0.22, v));
      return { x: cl(sx / sw / (N - 1)), y: cl(sy / sw / (N - 1)) };
    } catch (e) { return mid; }           // tainted canvas, or an image that never decoded
  }

  /** Place the image inside its scrap: zoom > 1 crops in, focus decides on what. */
  function frameImage(el, spec) {
    const img = el._img;
    if (!img) return;
    const z = Math.max(1, spec.zoom || 1);
    const f = spec.focus && spec.focus !== 'auto' ? spec.focus : focusOf(img);
    img.style.width = (z * 100).toFixed(3) + '%';
    img.style.height = (z * 100).toFixed(3) + '%';
    img.style.left = (f.x * 100 * (1 - z)).toFixed(3) + '%';
    img.style.top = (f.y * 100 * (1 - z)).toFixed(3) + '%';
    img.style.objectPosition = (f.x * 100).toFixed(1) + '% ' + (f.y * 100).toFixed(1) + '%';
  }

  const BUILDERS = {
    circle(spec, el) {
      const d = document.createElement('div');
      d.style.cssText = `position:absolute;inset:0;border-radius:50%;background:${PAL[spec.color] || spec.color || PAL.red}`;
      if (spec.opacity != null) d.style.opacity = spec.opacity;
      el.appendChild(d);
    },

    tornStrip(spec, el) {
      const rnd = rngFor((spec.seed || spec.id) + ':strip');
      const d = document.createElement('div');
      d.style.cssText = `position:absolute;inset:0;background:${PAL[spec.color] || spec.color || PAL.blue}`;
      d.style.clipPath = tornPath(el._w, el._h, rnd, spec.amp || 6, 4);
      el.appendChild(d);
      addShadow(el, TOK.sticker);
    },

    gridPatch(spec, el) {
      const rnd = rngFor((spec.seed || spec.id) + ':grid');
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('width', '100%'); svg.setAttribute('height', '100%');
      svg.style.cssText = 'position:absolute;inset:0';
      const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      r.setAttribute('width', '100%'); r.setAttribute('height', '100%');
      r.setAttribute('fill', 'url(#p-grid)');
      svg.appendChild(r);
      svg.style.clipPath = tornPath(el._w, el._h, rnd, 8, 3);
      el.appendChild(svg);
      addShadow(el, TOK.sticker);
    },

    halftone(spec, el) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('width', '100%'); svg.setAttribute('height', '100%');
      svg.style.cssText = 'position:absolute;inset:0';
      svg.style.opacity = spec.opacity == null ? 0.5 : spec.opacity;
      const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      r.setAttribute('width', '100%'); r.setAttribute('height', '100%');
      r.setAttribute('fill', spec.color === 'blue' ? 'url(#p-halftone-blue)' : 'url(#p-halftone-red)');
      svg.appendChild(r);
      if (spec.shape === 'circle') svg.style.clipPath = 'circle(50%)';
      el.appendChild(svg);
    },

    photo(spec, el) {
      const rnd = rngFor((spec.seed || spec.id) + ':photo');
      const S = TOK.sticker;
      const img = document.createElement('img');
      img.src = spec.src;
      img.decoding = 'sync';
      img.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;display:block';

      if (spec.mask === 'none') {
        // A real cutout already carries its own alpha, so the border has to be derived from
        // it: that is the one case worth paying for an feMorphology dilate.
        const wrap = document.createElement('div');
        wrap.style.cssText = 'position:absolute;inset:0';
        wrap.style.filter = 'url(#f-sticker)';
        wrap.appendChild(img);
        el.appendChild(wrap);
      } else {
        /* Torn mask: we generated the outline, so the white sticker edge is just the same
           torn path drawn slightly larger underneath. Two clip-paths and one drop-shadow
           instead of a per-frame morphology filter — roughly an order of magnitude cheaper,
           and the border follows the tear exactly. */
        const b = S.borderPx;
        const seedPath = rngFor((spec.seed || spec.id) + ':photo-edge');
        const sticker = document.createElement('div');
        sticker.style.cssText = `position:absolute;left:${px(-b)};top:${px(-b)};
          width:${px(el._w + b * 2)};height:${px(el._h + b * 2)};background:${PAL.sticker};`;
        sticker.style.clipPath = tornPath(el._w + b * 2, el._h + b * 2, seedPath, (spec.amp || 9) + b * 0.4, 3);
        sticker.style.filter =
          `drop-shadow(${S.shadowDx}px ${S.shadowDy}px ${S.shadowBlur}px rgba(28,26,23,${S.shadowAlpha}))`;
        // the clip goes on a wrapper, so the image inside is free to be bigger than the scrap
        const win = document.createElement('div');
        win.style.cssText = 'position:absolute;inset:0;overflow:hidden';
        win.style.clipPath = tornPath(el._w, el._h, rnd, spec.amp || 9, 3);
        win.appendChild(img);
        el.appendChild(sticker);
        el.appendChild(win);
      }
      el._img = img;
    },

    /**
     * A row of national flags as torn-paper scraps.
     *
     * Each flag keeps its own aspect ratio rather than being squeezed into a uniform box:
     * a flag drawn at the wrong proportions looks wrong to anyone who knows it. They are
     * laid out by their natural widths at a shared height, with a seeded tilt each so the
     * row reads as pieces of paper rather than a toolbar.
     */
    flagRow(spec, el) {
      const list = spec.flags || [];
      if (!list.length) return;
      const rnd = rngFor((spec.seed || spec.id) + ':flags');
      const S = TOK.sticker;
      const b = Math.max(2, Math.round(S.borderPx * 0.55));
      const gap = el._w * 0.025;
      const h = el._h;

      /* Natural widths are not known until the images decode, so start from the common
         3:2 and correct in fitEverything once they are in. */
      const row = document.createElement('div');
      row.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;' +
        `justify-content:center;gap:${px(gap)}`;
      el.appendChild(row);

      el._flagCells = list.map((f) => {
        const cell = document.createElement('div');
        cell.style.cssText = `position:relative;height:${px(h)};width:${px(h * 1.5)};flex:0 0 auto;`;
        cell.style.transform = `rotate(${(rnd() * 5 - 2.5).toFixed(2)}deg)`;

        const sticker = document.createElement('div');
        sticker.style.cssText = `position:absolute;left:${px(-b)};top:${px(-b)};right:${px(-b)};
          bottom:${px(-b)};background:${PAL.sticker};`;
        sticker.style.filter =
          `drop-shadow(${S.shadowDx}px ${S.shadowDy}px ${S.shadowBlur * 0.7}px rgba(28,26,23,${S.shadowAlpha}))`;

        const win = document.createElement('div');
        win.style.cssText = 'position:absolute;inset:0;overflow:hidden';

        const img = document.createElement('img');
        img.src = f.src;
        img.alt = f.country || '';
        img.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:fill';

        win.appendChild(img);
        cell.appendChild(sticker);
        cell.appendChild(win);
        row.appendChild(cell);
        return { cell, sticker, img, b };
      });
    },

    tape(spec, el) {
      const rnd = rngFor((spec.seed || spec.id) + ':tape');
      const d = document.createElement('div');
      d.style.cssText = `position:absolute;inset:0;background:${PAL.tape};opacity:.72;mix-blend-mode:multiply`;
      d.style.clipPath = tornPath(el._w, el._h, rnd, 4, 5);
      el.appendChild(d);
    },

    stampLabel(spec, el) {
      const rnd = rngFor((spec.seed || spec.id) + ':stamp');
      el.style.width = 'auto'; el.style.height = 'auto';
      const at = resolve(spec, 'at') || { x: .5, y: .5 };
      el.style.left = px(asX(at.x)); el.style.top = px(asY(at.y));
      el.style.transformOrigin = '0 50%';
      const box = document.createElement('div');
      const fs = asX(spec.size && spec.size.w ? spec.size.w : 0.045);
      box.className = 'stamp';
      box.textContent = spec.text || '';
      box.style.cssText = `background:${PAL[spec.color] || PAL.red};color:${PAL.sticker};
        font-size:${px(fs)};padding:${px(fs * .34)} ${px(fs * .62)};`;
      box.style.clipPath = tornPolygonPct(rnd, 1.6, 7, 8);
      el.appendChild(box);
      addShadow(el, TOK.sticker);
    },

    stickyNote(spec, el) {
      const d = document.createElement('div');
      d.className = 'sticky';
      d.style.cssText = `position:absolute;inset:0;background:${PAL.sticky};
        font-size:${px(asX(spec.fontSize || 0.042))};color:${PAL.ink};`;
      d.textContent = spec.text || '';
      el.appendChild(d);
      const curl = document.createElement('div');
      curl.style.cssText = `position:absolute;right:0;bottom:0;width:22%;height:22%;
        background:linear-gradient(135deg,transparent 48%,${PAL.stickyDeep} 50%)`;
      el.appendChild(curl);
      addShadow(el, TOK.sticker);
    },

    typewriterNote(spec, el) {
      el.style.width = 'auto'; el.style.height = 'auto';
      const at = resolve(spec, 'at') || { x: .5, y: .5 };
      el.style.left = px(asX(at.x)); el.style.top = px(asY(at.y));
      const d = document.createElement('div');
      d.className = 'typenote';
      d.style.cssText = `font-size:${px(asX(spec.fontSize || 0.026))};color:${PAL[spec.color] || PAL.inkSoft};
        font-family:${spec.font === 'elite' ? 'SpecialElite' : 'CourierPrime'};letter-spacing:.02em;`;
      d.textContent = spec.text || '';
      el.appendChild(d);
    },

    ransomTitle(spec, el) {
      el.style.width = 'auto'; el.style.height = 'auto';
      const at = resolve(spec, 'at') || { x: .5, y: .2 };
      el.style.left = '0'; el.style.right = '0';
      el.style.top = px(asY(at.y));
      el.style.textAlign = 'center';
      const fs = asX(resolve(spec, 'fontSize') || 0.13);
      const R = TOK.ransom;
      const rnd = rngFor((spec.seed || spec.id) + ':ransom');
      const chars = (spec.text || '').split('');
      let prevFont = null, prevFill = null;

      const row = document.createElement('div');
      row.style.cssText = `display:inline-flex;align-items:center;flex-wrap:nowrap;`;

      chars.forEach((ch, i) => {
        if (ch === ' ') {
          const sp = document.createElement('span');
          sp.style.cssText = `display:inline-block;width:${px(fs * 0.34)}`;
          row.appendChild(sp);
          return;
        }
        // no two neighbours share a font or a scrap colour
        let font, fill, guard = 0;
        do { font = pick(rnd, TOK.fonts.ransom); } while (font === prevFont && ++guard < 12);
        guard = 0;
        do { fill = pick(rnd, R.scrapFills); } while (fill === prevFill && ++guard < 12);
        // ink must clear the contrast floor against its own scrap
        let ink = null, best = 0, bestInk = PAL.ink;
        for (let k = 0; k < 16; k++) {
          const cand = pick(rnd, R.letterInks);
          const c = contrast(cand, fill);
          if (c > best) { best = c; bestInk = cand; }
          if (c >= R.minContrast) { ink = cand; break; }
        }
        if (!ink) ink = bestInk;
        prevFont = font; prevFill = fill;

        const padX = R.scrapPadPx.x * (fs / 140), padY = R.scrapPadPx.y * (fs / 140);
        const letter = document.createElement('span');
        letter.className = 'ransom-letter';
        letter.style.cssText = `width:${px(fs * 0.78 + padX * 2)};height:${px(fs * 1.16 + padY * 2)};
          margin:0 ${px(fs * 0.012)};`;
        const rot = (rnd() - 0.5) * 2 * R.rotJitterDeg;
        const dy = (rnd() - 0.5) * 2 * R.yJitterPx * (fs / 140);
        letter.style.transform = `translateY(${px(dy)}) rotate(${rot.toFixed(2)}deg)`;

        const scrap = document.createElement('span');
        scrap.className = 'ransom-scrap';
        scrap.style.cssText = `background:${fill};`;
        scrap.style.clipPath = tornPath(fs * 0.78 + padX * 2, fs * 1.16 + padY * 2, rnd, 3.5, 7);
        scrap.style.filter = `drop-shadow(3px 5px 4px rgba(28,26,23,.30))`;

        const glyph = document.createElement('span');
        glyph.className = 'ransom-glyph';
        glyph.textContent = ch;
        glyph.style.cssText = `font-family:${font};font-size:${px(fs * 0.80)};color:${ink};
          padding-top:${px(fs * 0.17)};`;

        letter.appendChild(scrap); letter.appendChild(glyph);
        row.appendChild(letter);
      });
      el.appendChild(row);
    },
  };

  /* ---------- captions ---------- */
  /** Strip height in px — mirrors stripHeight() in src/scenes.mjs. */
  /**
   * Give each flag its real proportions, now that the images have decoded.
   *
   * Flags differ widely: Afghanistan is 2:1, India and Pakistan 3:2, Bangladesh 5:3. Drawn
   * at one shared width they would all be subtly wrong, and a national flag drawn wrong is
   * the kind of mistake a viewer notices immediately. The row keeps a common height and
   * takes each flag's own width from the file.
   */
  function sizeFlags(el, spec) {
    const cells = el._flagCells;
    if (!cells || !cells.length) return;
    const h = el._h;
    for (const c of cells) {
      const nw = c.img.naturalWidth, nh = c.img.naturalHeight;
      const ratio = nw && nh ? nw / nh : 1.5;
      const w = h * ratio;
      c.cell.style.width = px(w);
      // the torn edge is generated per flag, at the size it actually ends up
      const rnd = rngFor((spec.seed || spec.id) + ':edge:' + (c.img.alt || ''));
      const inner = tornPath(w, h, rnd, 3.2, 6);
      c.cell.lastElementChild.style.clipPath = inner;
      const rndOut = rngFor((spec.seed || spec.id) + ':edge:' + (c.img.alt || ''));
      c.sticker.style.clipPath = tornPath(w + c.b * 2, h + c.b * 2, rndOut, 3.2 + c.b * 0.3, 6);
    }
  }

  function stripHeightPx() {
    const v = TOK.caption.stripHeightPx;
    const base = typeof v === 'number' ? v : (v[SUBS] != null ? v[SUBS] : v.en);
    return base * (CFG.aspect === '16x9' ? 0.78 : 1);
  }

  function buildCaptions() {
    const C = TOK.caption;
    const rnd = rngFor('captions');
    const h = stripHeightPx();
    capStrip = document.createElement('div');
    capStrip.className = 'cap-strip';
    const bottom = (C.bottomPx && C.bottomPx[CFG.aspect]) || 130;
    capStrip.style.cssText = `bottom:${px(bottom)};height:${px(h)};background:${PAL.sticker};z-index:900;`;
    capStrip.style.clipPath = tornPath(W, h, rnd, 9, 2.2);
    capStrip.style.filter = `drop-shadow(0 8px 14px rgba(28,26,23,.30))`;
    capText = document.createElement('div');
    capText.className = 'cap-text';
    capText.style.padding = `${px(C.padYPx || 0)} ${px(W * 0.055)}`;

    if (SUBS !== 'ur') {
      capInner = document.createElement('span');
      capInner.className = 'cap-inner';
      capInner.style.cssText = `line-height:${C.lineHeight};color:${PAL.ink};`;
      capText.appendChild(capInner);
    }
    if (SUBS !== 'en') {
      const U = C.urdu || {};
      capInnerUr = document.createElement('span');
      capInnerUr.className = 'cap-inner-ur';
      capInnerUr.style.cssText = `line-height:${U.lineHeight || 2.0};color:${PAL.ink};` +
        `font-family:${U.fontFamily || 'NotoNastaliqUrdu'};` +
        (SUBS === 'both' ? `margin-top:${px(U.gapPx || 14)};` : '');
      capText.appendChild(capInnerUr);
    }
    capStrip.appendChild(capText);
    document.getElementById('overlay').appendChild(capStrip);
  }

  /* keyword markup: **bold** → red */
  function capHtml(text) {
    const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return esc(text).replace(/\*\*(.+?)\*\*/g, `<b style="color:${TOK.caption.keywordColor}">$1</b>`);
  }

  /* ---------- face cam (pre-extracted PNG frames keep it deterministic) ---------- */
  function buildFaceCam(fc) {
    const d = TOK.faceCam;
    faceCamEl = document.createElement('div');
    const size = d.diameterPx * (CFG.aspect === '16x9' ? .8 : 1);
    const side = fc.side === 'left' ? `left:${px(W * .07)}` : `right:${px(W * .07)}`;
    faceCamEl.style.cssText = `position:absolute;${side};bottom:${px(H * (CFG.aspect === '16x9' ? .17 : .21))};
      width:${px(size)};height:${px(size)};border-radius:50%;overflow:hidden;z-index:950;
      border:${d.borderPx}px solid ${d.borderColor};background:${PAL.ink};
      box-shadow:8px 12px 0 rgba(28,26,23,.28)`;
    const img = document.createElement('img');
    img.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block';
    faceCamEl.appendChild(img);
    faceFrames = { img, dir: fc.framesBase, count: fc.frameCount, fps: fc.fps || 30, start: fc.start || 0, end: fc.end };
    document.getElementById('overlay').appendChild(faceCamEl);
  }

  /* ---------- credits ---------- */
  function buildCredits(cr) {
    creditsEl = document.createElement('div');
    creditsEl.style.cssText = `position:absolute;inset:0;z-index:980;display:flex;align-items:center;
      justify-content:center;background-image:url(${CFG._paper});background-size:cover;`;
    const inner = document.createElement('div');
    inner.className = 'credits';
    inner.style.cssText = `font-size:${px(TOK.credits.fontSizePx * (CFG.aspect === '16x9' ? .85 : 1))};
      line-height:${TOK.credits.lineHeight};color:${PAL.ink};padding:0 ${px(W * .08)};max-width:100%;`;
    inner.textContent = cr.text;
    creditsEl.appendChild(inner);
    document.getElementById('overlay').appendChild(creditsEl);
  }

  /* ---------- init ---------- */
  async function init(cfg) {
    CFG = cfg; TOK = cfg.tokens; PAL = TOK.palette; MOT = TOK.motion;
    SUBS = cfg.subs || 'en';
    const dim = TOK.canvas.aspects[cfg.aspect];
    W = dim.w; H = dim.h;

    const stage = document.getElementById('stage');
    stage.style.width = W + 'px';
    stage.style.height = H + 'px';

    CFG._paper = makePaperTexture(W, H, cfg.seed || 'collage', PAL);

    const camera = document.getElementById('camera');
    camera.innerHTML = '';

    (cfg.scenes || []).forEach((scene, si) => {
      const sEl = document.createElement('div');
      sEl.className = 'scene';
      sEl.dataset.i = String(si);
      // each scene carries its own paper so the push-in moves background and paper together
      const bg = document.createElement('div');
      bg.style.cssText = `position:absolute;inset:0;background-image:url(${CFG._paper});
        background-size:cover;z-index:0;`;
      sEl.appendChild(bg);

      (scene.layers || []).forEach((spec, li) => {
        spec.id = spec.id || `s${si}l${li}`;
        spec.seed = spec.seed || `${cfg.seed}:${spec.id}`;
        const el = elLayer(spec, scene);
        const build = BUILDERS[spec.type];
        if (!build) { console.warn('unknown layer type', spec.type); return; }
        build(spec, el);
        sEl.appendChild(el);
        layerIndex.push({ el, spec, scene, si });
      });

      camera.appendChild(sEl);
      sceneEls.push({ el: sEl, scene });
    });

    buildCaptions();
    if (cfg.faceCam) buildFaceCam(cfg.faceCam);
    if (cfg.credits) buildCredits(cfg.credits);

    /* Nothing may be captured before fonts and images are actually decoded.
       document.fonts.ready is not enough on its own: it only waits for faces the page is
       *already using*, and every caption element is empty at this point, so Archivo and
       Nastaliq would never be fetched. Caption fitting would then measure a fallback font
       and store sizes that overflow the strip once the real font arrives. Load every
       declared face explicitly first. */
    await Promise.all([...document.fonts].map((f) => f.load().catch(() => {})));
    await document.fonts.ready;
    fitEverything();
    const imgs = [...document.images].filter((i) => i.src);
    await Promise.all(imgs.map((i) => (i.decode ? i.decode().catch(() => {}) : Promise.resolve())));
    for (const { el, spec } of layerIndex) {
      if (spec.type === 'photo') frameImage(el, spec);
      else if (spec.type === 'flagRow') sizeFlags(el, spec);
    }
    seek(0);
    window.__COLLAGE_READY__ = true;
    return { w: W, h: H, layers: layerIndex.length };
  }

  /** Measured once, after fonts load: nothing may overflow its container at render time. */
  function fitEverything() {
    // captions: largest size at which the phrase fits the strip in <= maxLines
    const C = TOK.caption;
    const U = C.urdu || {};
    /* clientWidth includes the padding, so subtract it: the text box is narrower than the
       strip, and a width test against the padded figure can never fail. */
    const availW = capText
      ? capText.clientWidth - parseFloat(getComputedStyle(capText).paddingLeft || 0) * 2
      : W;
    /* Height each block may use. The padding keeps ink off the torn edge, and in bilingual
       mode Urdu gets the larger share because Nastaliq needs more than twice the leading. */
    const padY = (C.padYPx || 0) * (CFG.aspect === '16x9' ? 0.78 : 1);
    const gapY = SUBS === 'both' ? (U.gapPx || 16) : 0;
    const inner = Math.max(40, (capStrip ? capStrip.clientHeight : 0) - padY * 2 - gapY);
    const share = SUBS === 'both' ? { en: 0.34, ur: 0.66 } : { en: 1, ur: 1 };
    const enLines = SUBS === 'both' ? (C.maxLinesBilingual || 2) : C.maxLines;

    const fitInto = (el, texts, store, size0, lineH, maxLines, availH) => {
      if (!el) return;
      for (const t of texts) {
        el.innerHTML = capHtml(t);
        let size = size0;
        for (let i = 0; i < 30; i++) {
          el.style.fontSize = px(size);
          const lines = Math.round(el.scrollHeight / (size * lineH));
          if (el.scrollWidth <= availW && el.scrollHeight <= availH && lines <= maxLines) break;
          size *= 0.94;
        }
        store.set(t, size);
      }
      el.innerHTML = ''; el._html = null;
    };

    const caps = CFG.captions || [];
    fitInto(capInner, caps.map((c) => c.text),
      capFit, C.fontSizePx * (CFG.aspect === '16x9' ? 0.8 : 1),
      C.lineHeight, enLines, inner * share.en);
    fitInto(capInnerUr, caps.filter((c) => c.textUr).map((c) => c.textUr),
      capFitUr, (U.fontSizePx || 54) * (CFG.aspect === '16x9' ? 0.8 : 1),
      U.lineHeight || 2.3, U.maxLines || 2, inner * share.ur);
    // ransom titles: scale the whole row down rather than let a long word run off-frame
    for (const { el, spec } of layerIndex) {
      if (spec.type !== 'ransomTitle') continue;
      const row = el.firstElementChild;
      if (!row) continue;
      const maxW = W * (spec.maxWidth || 0.90);
      const w = row.getBoundingClientRect().width;
      if (w > maxW) {
        const k = maxW / w;
        row.style.transform = `scale(${k.toFixed(4)})`;
        row.style.transformOrigin = '50% 50%';
      }
    }
  }

  /* ---------- seek ---------- */
  function seek(t) {
    const q = MOT.quantizeFps;
    const tq = Math.floor(t * q) / q;   // paper moves on 12s — the stop-motion feel

    // scenes: hard cuts, each with its own push-in
    for (const { el, scene } of sceneEls) {
      const local = t - scene.start;
      const on = local >= 0 && local < scene.dur;
      el.style.display = on ? 'block' : 'none';
      if (!on) continue;
      const p = clamp01(local / scene.dur);
      const s = 1 + (MOT.pushInScale - 1) * p;
      el.style.transform = `scale(${s.toFixed(5)})`;
    }

    for (const { el, spec, scene } of layerIndex) {
      const local = t - scene.start - (spec.delay || 0);
      if (local < 0 || t >= scene.start + scene.dur) { el.style.visibility = 'hidden'; continue; }

      const slq = Math.floor((tq - scene.start) * 1000) / 1000;   // scene-local, quantised
      const lq = Math.floor((tq - scene.start - (spec.delay || 0)) * 1000) / 1000;

      /* Exit. A layer that only ever arrives leaves the frame static for the rest of the
         shot; outAt is what lets one piece make room for the next. */
      let exTx = 0, exTy = 0, exSc = 1, exOp = 1;
      if (spec.outAt != null) {
        const q = clamp01(((slq - spec.outAt) * 1000) / (MOT.exitMs || 150));
        if (q >= 1) { el.style.visibility = 'hidden'; continue; }
        if (q > 0) {
          const e = easeOutCubic(q);
          exOp = 1 - e;
          switch (spec.out) {
            case 'slideL': exTx = -e * W * 0.22; break;
            case 'slideR': exTx = e * W * 0.22; break;
            case 'lift':   exTy = -e * H * 0.10; break;
            case 'drop':   exTy = e * H * 0.10; break;
            default:       exSc = 1 - e * 0.14;
          }
        }
      }
      el.style.visibility = 'visible';

      const durMs = spec.in === 'drop' ? MOT.dropMs : spec.in === 'stamp' ? MOT.stampMs : MOT.slideMs;
      const p = clamp01((Math.max(0, lq) * 1000) / durMs);

      let tx = 0, ty = 0, sc = 1, op = 1;
      const e = easeOutBack(p, MOT.overshoot);
      switch (spec.in) {
        case 'drop':   ty = (1 - e) * -H * 0.14; op = clamp01(p * 3); break;
        case 'slideL': tx = (1 - e) * -W * 0.28; op = clamp01(p * 3); break;
        case 'slideR': tx = (1 - e) *  W * 0.28; op = clamp01(p * 3); break;
        case 'stamp':  sc = 1 + (1 - easeOutCubic(p)) * 0.55; op = clamp01(p * 4); break;
        case 'pop':    sc = e; op = clamp01(p * 4); break;
        default:       op = 1;
      }

      const base = spec.rot || 0;
      const wob = spec.wobble === false ? 0
        : MOT.wobbleAmpDeg * Math.sin(2 * Math.PI * MOT.wobbleHz * tq + (hashStr(spec.id) % 628) / 100);

      el.style.opacity = (op * exOp).toFixed(3);
      el.style.transform =
        `translate(${(tx + exTx).toFixed(2)}px,${(ty + exTy).toFixed(2)}px) ` +
        `rotate(${(base + wob).toFixed(3)}deg) scale(${(sc * exSc).toFixed(4)})`;
    }

    // captions — driven by audio phrase boundaries, never by scene timing
    if (capStrip) {
      const ph = (CFG.captions || []).find((c) => t >= c.start && t < c.end);
      if (ph) {
        capStrip.style.visibility = 'visible';
        const fade = clamp01(((t - ph.start) * 1000) / MOT.captionFadeMs);
        capStrip.style.opacity = fade.toFixed(3);
        if (capInner) {
          const html = capHtml(ph.text);
          if (capInner._html !== html) {
            capInner.innerHTML = html;
            capInner._html = html;
            capInner.style.fontSize = px(capFit.get(ph.text) || TOK.caption.fontSizePx);
          }
        }
        if (capInnerUr) {
          const htmlUr = ph.textUr ? capHtml(ph.textUr) : '';
          if (capInnerUr._html !== htmlUr) {
            capInnerUr.innerHTML = htmlUr;
            capInnerUr._html = htmlUr;
            capInnerUr.style.fontSize =
              px(capFitUr.get(ph.textUr) || (TOK.caption.urdu && TOK.caption.urdu.fontSizePx) || 58);
          }
        }
      } else {
        capStrip.style.visibility = 'hidden';
      }
    }

    if (faceCamEl && faceFrames) {
      const fc = faceFrames;
      const on = t >= fc.start && (fc.end == null || t < fc.end);
      faceCamEl.style.visibility = on ? 'visible' : 'hidden';
      if (on && fc.count) {
        const idx = Math.min(fc.count - 1, Math.max(0, Math.floor((t - fc.start) * fc.fps)));
        const want = `${fc.dir}/${String(idx + 1).padStart(6, '0')}.png`;
        if (fc.img.getAttribute('src') !== want) fc.img.setAttribute('src', want);
      }
    }

    if (creditsEl) {
      const cr = CFG.credits;
      creditsEl.style.visibility = t >= cr.start ? 'visible' : 'hidden';
      if (capStrip && t >= cr.start) capStrip.style.visibility = 'hidden';
    }
  }

  window.COLLAGE = { init, seek, tornPath, mulberry32, hashStr, contrast };
})();

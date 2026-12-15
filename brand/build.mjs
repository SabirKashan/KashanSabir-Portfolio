#!/usr/bin/env node
/*
 * Muraqqa channel identity — icon, banner, colour reference.
 *
 * Reuses the real render engine (collage/stage/engine.js) instead of a second design
 * tool, so the brand shares exact visual DNA with the videos: same paper texture, same
 * palette, same ransom-note title treatment, same fonts. Two synthetic canvas sizes
 * ("icon", "banner") are added to a cloned tokens object in memory only — style.tokens.json
 * on disk is untouched. Every layer uses in:'none' (already-arrived) since this is a single
 * still, not a timed shot.
 */
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadTokens, ensureDir } from '../collage/src/util.mjs';
import { serve, openStage } from '../collage/src/render.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = ensureDir(path.join(HERE, 'out'));

function brandTokens() {
  const t = structuredClone(loadTokens());
  t.canvas.aspects.icon = { w: 1600, h: 1600 };
  t.canvas.aspects.banner = { w: 2560, h: 1440 };
  return t;
}

const NASTALIQ_CSS =
  'font-family:NotoNastaliqUrdu;direction:rtl;font-weight:700;' +
  'font-feature-settings:"calt" 1,"liga" 1;text-align:center;white-space:nowrap;';

/** Injects a raw Nastaliq element — no engine layer type carries Arabic script correctly. */
async function injectNastaliq(page, { text, xFrac, yFrac, fontFrac, color }) {
  await page.evaluate(({ text, xFrac, yFrac, fontFrac, color, css }) => {
    const host = document.getElementById('camera');
    const scene = host.querySelector('.scene');
    const d = document.createElement('div');
    const stage = document.getElementById('stage');
    const W = stage.clientWidth, H = stage.clientHeight;
    d.style.cssText = `${css}position:absolute;left:${xFrac * W}px;top:${yFrac * H}px;
      transform:translate(-50%,-50%);font-size:${fontFrac * W}px;color:${color};z-index:70;`;
    d.textContent = text;
    scene.appendChild(d);
  }, { text, xFrac, yFrac, fontFrac, color, css: NASTALIQ_CSS });
}

function iconScene(tokens) {
  const w = 0.86;
  const h = ((w * tokens.canvas.aspects.icon.w) / tokens.canvas.aspects.icon.h); // square aspect -> same fraction
  return {
    start: 0, dur: 2,
    layers: [
      { type: 'circle', id: 'ring', z: 1, color: 'inkSoft', in: 'none', delay: 0,
        at: { x: 0.5, y: 0.5 }, size: { w: w + 0.035, h: h + 0.035 } },
      { type: 'circle', id: 'base', z: 2, color: 'red', in: 'none', delay: 0,
        at: { x: 0.5, y: 0.5 }, size: { w, h } },
      { type: 'halftone', id: 'tex', z: 3, color: 'red', shape: 'circle', opacity: 0.16, in: 'none', delay: 0,
        at: { x: 0.5, y: 0.5 }, size: { w, h } },
    ],
  };
}

function bannerScene() {
  const safeY = [0.353, 0.647]; // YouTube banner safe area, vertical
  return {
    start: 0, dur: 2,
    layers: [
      { type: 'gridPatch', id: 'gL', z: 1, in: 'none', delay: 0,
        at: { x: 0.095, y: 0.22 }, size: { w: 0.16, h: 0.16 } },
      { type: 'halftone', id: 'hR', z: 1, color: 'blue', opacity: 0.35, in: 'none', delay: 0,
        at: { x: 0.915, y: 0.78 }, size: { w: 0.22, h: 0.22 } },
      { type: 'circle', id: 'cR', z: 1, color: 'orange', in: 'none', delay: 0,
        at: { x: 0.93, y: 0.20 }, size: { w: 0.10, h: 0.10 } },
      { type: 'tornStrip', id: 'tL', z: 1, color: 'blueLight', in: 'none', delay: 0,
        at: { x: 0.08, y: 0.80 }, size: { w: 0.14, h: 0.08 } },
      { type: 'ransomTitle', id: 'wordmark', z: 60, text: 'MURAQQA', in: 'none', delay: 0,
        at: { y: safeY[0] + 0.065 }, fontSize: 0.085 },
      { type: 'stampLabel', id: 'tagline', z: 62, text: 'PAPER-CUT HISTORY', color: 'red', in: 'none', delay: 0,
        at: { x: 0.5, y: safeY[1] - 0.075 }, size: { w: 0.024 } },
    ],
  };
}

async function shoot(aspect, scene, tokens, nastaliq) {
  const { server, port } = await serve();
  const cfg = { aspect, tokens, seed: 'muraqqa-brand', scenes: [scene] };
  const { browser, page } = await openStage({ port, aspect, cfg, browser: process.env.COLLAGE_BROWSER });
  if (nastaliq) await injectNastaliq(page, nastaliq);
  await page.evaluate((t) => window.COLLAGE.seek(t), 0.1);
  const file = path.join(OUT, `${aspect}.png`);
  await page.screenshot({ path: file, type: 'png' });
  await browser.close();
  server.close();
  return file;
}

async function main() {
  const tokens = brandTokens();

  const icon = await shoot('icon', iconScene(tokens), tokens, {
    text: 'مرقع', xFrac: 0.5, yFrac: 0.5, fontFrac: 0.30, color: tokens.palette.sticker,
  });
  console.log('icon  ->', icon);

  // The banner keeps the same Latin ransom-title + red stamp lockup as every video's title
  // card — the Urdu mark lives on the icon instead, where a single glyph cluster reads at
  // any size; squeezing it in here too would crowd the safe area.
  const banner = await shoot('banner', bannerScene(), tokens, null);
  console.log('banner->', banner);
}

main().catch((e) => { console.error(e); process.exit(1); });

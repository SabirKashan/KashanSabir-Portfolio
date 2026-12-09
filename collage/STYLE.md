# Collage Style Guide

The look: **Vox-style paper collage**. Everything on screen should look like it was cut out with
scissors, laid on a desk, and photographed. Nothing should look like a slide deck.

`style.tokens.json` is the machine-readable twin of this file. The renderer reads **only** the JSON.
If you change a value here, change it there too — they are meant to stay in lockstep.

---

## 1. Background

Warm grey / beige **crumpled paper**, generated procedurally (SVG `feTurbulence` + displacement),
never a stock photo. Procedural means it is deterministic, licence-free and resolution-independent.

- Base: `paperWarm #E8E2D4`, shifting toward `paperGrey #D9D3C5` in the creases.
- Crumple: 4 octaves of fractal noise at `0.0075` base frequency.
- Grain overlay at `0.22` opacity, plus a `0.30` vignette so the edges sit back.
- The background **never moves on its own**. Only the camera push-in moves it.

## 2. Titles — ransom-note letters

Every letter is its own cut-out scrap. This is the signature of the style, so it gets strict rules.

- Each letter picks its **own font** from `fonts.ransom` (8 faces), its **own ink** from
  `ransom.letterInks`, and its **own scrap colour** from `ransom.scrapFills`.
- Each scrap is rotated by up to **±7°** and offset vertically by up to **±10px**.
- Scraps have torn edges (never straight rectangles) and a soft drop shadow.
- **Adjacent letters must not repeat a font or a scrap colour.** The generator enforces this.
- Ink-on-scrap contrast must be **≥ 4.5:1**. The generator re-picks until it passes, so a title is
  never unreadable — this is a hard constraint, not a preference.
- Spaces between words are real gaps (~0.4em), not scraps.

## 3. Photos

- Subject separated from its background — either a true cutout or a **torn-paper mask**.
- **White sticker border**, 16px, following the subject's outline (SVG `feMorphology` dilate).
- Soft drop shadow, offset down-right (`6px, 10px`, blur 12, alpha 0.34) — one consistent light
  source from the upper left across the whole video.
- Some photos are held down with **masking tape** at one or two corners: a translucent
  `tape #E8E0C8` strip, rotated 10–40°, with frayed ends.

## 4. Decorations

Used to build depth behind subjects. Never centred, never symmetrical.

- **Big circles** in `red` or `orange`, sitting *behind* the subject, often bleeding off-frame.
- **Grid-paper patches** — faint blue 40px grid on off-white, torn edges, rotated slightly.
- **Halftone textures** — dot patterns in red/blue at low opacity, for print feel.
- **Torn paper strips** in `blue` and `orange`, used as rules, underlines and frame edges.

## 5. Labels

- **Stamp tags**: bold condensed (`Oswald`/`BebasNeue`), uppercase, wide letter-spacing, white on
  `red`, slightly rotated, with a roughened edge so it reads as rubber-stamped, not as a UI chip.
- **Sticky notes**: `sticky #F2D04B` square with a curled corner and handwritten `Caveat` text.
- **Typewriter notes**: `SpecialElite`/`CourierPrime`, small, dark, for dates and marginalia.

## 6. Captions

- Bottom of frame, on a **torn white paper strip** (`caption.stripHeightPx` 210).
- Bold sans (`Archivo`), 64px, max 2 lines, max ~26 characters a line.
- **Key words in `red #D3321F`** — one or two per phrase, never more.
- They appear **phrase by phrase, in sync with the voice**, snapped to the audio's phrase
  boundaries. A caption never leads or lags its phrase by more than one frame (33ms).

## 7. Motion

The feel is **stop-motion**, not smooth animation. This is deliberate and it is the main thing that
separates this look from a corporate template.

- Paper pieces read time from a **12fps quantiser** while the camera runs at the full 30fps. That
  mismatch is what makes the paper feel hand-moved.
- Pieces **slide or drop in** over 180–260ms with an `easeOutBack` overshoot (1.70) so they land
  and settle rather than glide to a stop.
- A constant **wobble** of ±0.6° at 0.45Hz keeps everything alive.
- The camera does **slow push-ins only** — up to 1.06× over a scene, linear. No pans, no zoom-outs,
  no easing on the camera.
- Banned: fades between scenes, blur transitions, bounce easing on the camera, anything that reads
  as PowerPoint.

## 8. Optional face cam

Round bubble, 360px, `red` 14px border, hard-edged shadow. Bottom-left or bottom-right, never
centred, never overlapping the caption strip.

## 9. Credits card

Final 4 seconds. Every photo source, its author and its licence, in `CourierPrime` on paper.
This is how the project satisfies CC-BY attribution **inside the video**, not just in a text file.
A render **fails** rather than ship an image whose attribution is missing.

## 10. Colour discipline

Red and orange are **accents**, not fills — they should cover well under a quarter of the frame.
Blue appears only in grid patches, torn strips and halftone. If a frame looks busy, remove a
decoration rather than recolouring it.

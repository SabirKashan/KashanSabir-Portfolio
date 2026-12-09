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
- Two framings, and they are different shapes: a **wide** shot is a tall scrap (h/w 1.18) showing
  the subject in its setting; a **close** shot is a wide scrap (h/w 0.80) cropped ~1.55× into the
  detail. Cutting between them on one subject is what makes a hard cut read as a new shot.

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

## 8. Pacing and cutting

Shot length is the one number that separates this from a slideshow, and it is the easiest thing
to get wrong. The reference work runs **1–2 seconds per shot** in explanatory passages and under a
second in a hook. A phrase of narration is a unit of speech, not a unit of looking.

- A narration phrase is cut into **shots of at most 2.4s** (`pacing.maxShotSeconds`), never below
  1.1s. The caption carries straight across the cut: captions follow audio boundaries and never
  scene timing, so cutting inside a phrase costs nothing in sync.
- Consecutive shots of the same phrase **alternate wide and close** on the same subject. A close
  shot is a different shape — a wide scrap, cropped in ~1.55× — not just a bigger one.
- Every photo's crop sits on **where the detail actually is**, measured from the image's own
  gradient energy, not on its geometric centre. Centre-cropping is how a shot ends up being sky.
- A shot opens with its composition arriving in the first ~0.2s, then schedules **beats** across
  `pacing.beatWindow` (30–72% of the shot): a decoration swapping out for another, tape landing,
  a label stamping on, a second torn strip sliding in. The window stops well short of the cut so
  the last beat is readable before the frame changes.
- Things **leave** as well as arrive. A shot where nothing ever exits goes static by its midpoint.
- A keyword label belongs to its phrase, not its shot — show it once, on the phrase's first shot.
  Repeating the same sticky note after a cut reads as a mistake.
- Budget, enforced by `collage lint`: the frame holds still for no more than **38% of the runtime**
  and never for more than **1.7s** at a stretch. "Holds still" means time beyond the 0.35s an entry
  takes to settle, with nothing arriving, leaving or cutting.

## 8a. Pictures: enough of them, and the right ones

- **One photograph per shot.** A 25-shot film needs about 25 pictures, not six shown four
  times each. Repeating a photograph inside a minute reads as having run out of material.
  `collage assets` asks for roughly one per shot (`phrases × 2.5`), and the composer spends
  each one before any is shown twice.
- **Every country the subject spans gets its share.** Commons will not do this for you:
  searching "Grand Trunk Road Afghanistan" returns the same Indian photographs as the bare
  title, because the search ignores a word the file titles never contain. So the countries
  are found in the article's own words and searched for in their own right — and each gets
  its share before anything takes a second helping.
- **Search the route's towns, not the country.** "Afghanistan road" finds roads in
  Afghanistan; "Kabul Afghanistan road" finds *this* road. The article names the places it
  runs through, so each place is attached to the country named nearest to it and searched
  with it. Without this a four-country road is illustrated with roads in Balochistan, Sindh
  and Madhya Pradesh — the right countries, nowhere near the road.
- **A result that matches nothing is dropped, not merely ranked low.** Commons answers a
  rare query with whatever it has; a search for "Teknaf Bangladesh road" came back with a
  seed orchard in Oregon. If a title shares no word with the search that found it or with
  the subject, it cannot honestly be put against any claim, so it goes.
- Accidents, military subjects and archive dump filenames are scored *down*, not banned: a
  film about a war or a crash genuinely needs them, and only the topic can say.

## 9. Flags

Flags make a claim, so they follow the narration rather than the article. The countries are
taken from the **script**, not the research: the Grand Trunk Road article names Myanmar only
as the far side of a border, and flying its flag would say something the script never says.

- They appear on the one sentence that names the countries, and stay up for all of it. On
  every shot they stop being a fact and become wallpaper.
- Each flag keeps its **own proportions** — Afghanistan 2:1, India and Pakistan 3:2,
  Bangladesh 5:3. Drawn to one shared box they are all subtly wrong, and a national flag
  drawn wrong is noticed immediately.
- Torn-paper edge and white border like any other cutout, with a seeded tilt each, so the
  row reads as scraps rather than a toolbar.
- Fetched from Commons by exact file name, licence recorded and listed in `CREDITS.txt`
  like every other image, even though national flags are public domain.

## 9. Urdu subtitles

Urdu is optional and off unless the script has a `# Script (Urdu)` block. `--subs en|ur|both`
chooses what goes on screen; `--lang ur` makes the *voiceover* Urdu too.

- **Nastaliq, not Naskh.** Noto Nastaliq Urdu. A Naskh face is legible but reads as foreign.
- Nastaliq ink overshoots its line box in both directions, so it takes **2.3× line height** and a
  hard **two-line cap** — against 1.12× and three lines for English.
- The caption strip grows to suit: 250px English only, 330px Urdu only, 450px for both. The safe
  band moves with it automatically, so photos shrink rather than collide.
- Bold keywords go red in both scripts, and should mark the *same fact* in each language.
- **Latin digits in Urdu lines.** espeak-ng silently drops Urdu-Indic numerals (۴۴, ۱۸۳۰) from its
  phonemes, so they would be spoken as nothing. `3,655` and `N-5` are read correctly in Urdu.
- Urdu and English lines must pair one to one. The parser refuses the file otherwise: a caption one
  line out of step with the voice is worse than no Urdu at all.

## 9a. Using your own voice

Two ways, and they are not equally good.

- **One clip per phrase — `--vo-dir folder/`.** Record each phrase as its own file, named so they
  sort into script order (`01.wav`, `02.wav`, ...). The boundaries are the file lengths, so the
  captions are exact. Verified to reproduce known timings to the millisecond. **Prefer this.**
- **One long file — `--vo take.wav`.** The boundaries have to be *found*, by looking for the pauses
  between phrases and matching the stretches between them against the durations the script
  predicts. Measured against ground truth: with an ordinary beat between phrases, 0 or 1 captions
  in 11 land wrong and none land late. Run the phrases together, leaving a gap no longer than the
  pauses inside a sentence, and several land seconds out — nothing in the audio marks the join,
  and no amount of searching recovers it.

So if you record in one take, **leave a clear beat — about half a second — between phrases**, and
pause less inside them. There is no confidence score on this path on purpose: a take that aligns
perfectly and a take that aligns badly look the same to every measure tried, so the tool states the
method's limits rather than scoring a guess.

## 10. Optional face cam

Round bubble, 360px, `red` 14px border, hard-edged shadow. Bottom-left or bottom-right, never
centred, never overlapping the caption strip.

## 11. Credits card

Final 4 seconds. Every photo source, its author and its licence, in `CourierPrime` on paper.
This is how the project satisfies CC-BY attribution **inside the video**, not just in a text file.
A render **fails** rather than ship an image whose attribution is missing.

## 12. Colour discipline

Red and orange are **accents**, not fills — they should cover well under a quarter of the frame.
Blue appears only in grid patches, torn strips and halftone. If a frame looks busy, remove a
decoration rather than recolouring it.

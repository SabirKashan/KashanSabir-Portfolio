---
name: collage
description: Make a Vox-style paper-collage explainer video from a single topic — research, free-licensed photos, voiceover, word-synced captions and a credits card, rendered to MP4 in 9:16 and 16:9. Use when the user asks for a collage video, an explainer reel, or runs /collage.
---

# Collage explainer videos

Turns one topic into a finished paper-collage explainer MP4.

**The look is defined in `collage/STYLE.md`. Read it before art-directing anything.**
`collage/style.tokens.json` is its machine-readable twin — the renderer reads only the JSON.
Never hardcode a colour, font or motion value that belongs in those files.

## Pipeline

Run these from the repo root. Every step writes a numbered artifact under `runs/<slug>/`,
so any step can be re-run without redoing the ones before it.

```bash
node collage/bin/collage.mjs doctor                    # once per machine
node collage/bin/collage.mjs research "<topic>"        # → 00-research.json
#   ... you write 01-script.md, then STOP and show it ...
node collage/bin/collage.mjs assets   <slug>           # → 02-assets.json + CREDITS.txt
node collage/bin/collage.mjs voice    <slug>           # → 03-voice.wav + 04-timing.json
node collage/bin/collage.mjs build    <slug>           # → 05-scenes.json (lints both aspects)
node collage/bin/collage.mjs render   <slug>           # → renders/<slug>.mp4 (+ -16x9)
```

## Your part: writing the script

After `research`, write `runs/<slug>/01-script.md` yourself. This is the one creative step
that is not code. Follow the template in an existing run.

- Front matter: `topic`, `slug`, `title`, `subtitle`, `target_seconds`, `voice`.
- One `- ` bullet per **phrase** — one caption and one beat of narration. A phrase becomes
  *several* shots, not one: `build` cuts anything over 2.4s into shorter shots automatically,
  so write for the ear and let the composer handle the cutting.
- Wrap 1–2 words per phrase in `**bold**`. Those become the red caption words *and* the
  on-screen stamp and sticky-note labels, so choose words worth enlarging.
- Keep phrases under ~14 words so captions fit the strip.
- 30–60s of speech is ~90–170 words. Check with `target_seconds`.
- **Add a `# Fact check` table** mapping every claim to the source sentence in
  `00-research.json`. If a claim is not in the research, cut it — do not fill gaps from memory.
- **Urdu is optional.** Add a `# Script (Urdu)` block with one line per English phrase, in the
  same order, and `build` turns subtitles on by itself. Use **Latin digits** in the Urdu —
  espeak-ng silently drops Urdu-Indic numerals, so they get spoken as nothing.

**Then stop and show the user the script before running `assets`.** This is a hard gate:
the voiceover, the scene count and the render all follow from it, so it is much cheaper to
fix here. Re-running `voice` after an edit is required if the number of phrases changes.

## Rules that are not negotiable

- **Licensing.** Only PD, CC0, CC BY and CC BY-SA ship. NC and ND are rejected on purpose.
  Every image must appear in `CREDITS.txt` *and* on the end card; `build` fails otherwise.
  Never add an image by hand without its author and licence.
- **Captions own the bottom band.** `build` refuses any photo or label that reaches into it.
  If the linter complains, move the element — do not shrink the caption strip.
- **Determinism.** The renderer has no CSS animations and no `requestAnimationFrame`;
  everything is computed from `t` in `seek(t)`. Keep it that way or frames stop reproducing.
- **Pacing.** Shots run 1.1–2.4s and the frame may hold still for at most 38% of the runtime,
  never more than 1.7s at a stretch. `lint` prints the measurement and warns when it is over.
  A graph that passes every other check can still be a slideshow — read the pacing line.
- **Urdu and English captions pair one to one.** The parser refuses a mismatched file rather
  than let a caption drift a line out of step with the voice. Never "fix" it by padding a line.

## Flags worth knowing

| Flag | Use |
|---|---|
| `--subs en\|ur\|both` | Which subtitle languages go on screen. Defaults to `both` when the script has an Urdu block. |
| `--lang ur` | Urdu voiceover. Kokoro ships no Urdu voice: the text is phonemised by espeak-ng as Urdu and spoken by a Hindi voice (`hf_beta` by default), whose IPA is all but identical. |
| `--vo path.wav` | The user's own recording, one file. Phrase boundaries are *inferred* from the pauses, so they are only as good as the pauses left: with an ordinary beat between phrases, 0-1 captions in 11 are out by ~0.4s; run phrases together and several are out by seconds. Prefer `--vo-dir`. |
| `--vo-dir folder/` | The user's own voice, one clip per phrase (`01.wav`, `02.wav`, ... sorted into script order, one per phrase). Boundaries come from the file lengths, so timing is exact — the same guarantee the generated voiceover gives. This is the right answer when the user asks to use their own voice. |
| `--variant <name>` | Keep a second voiceover of a topic beside the first instead of overwriting it: `03-voice.<name>.wav`, `04-timing.<name>.json`, `05-scenes.<name>.json`, `renders/<slug>-<name>.mp4`. Pass the same `--variant` to `voice`, `build`, `lint`, `stills` and `render`. Use it for an Urdu-voiceover cut of a topic that already has an English one. |
| `--voice af_heart` | Kokoro voice id. |
| `--count <n>` | How many photographs to fetch. Defaults to about one per shot (`phrases × 2.5 + 3`); raise it if shots still repeat a picture. |
| `--countries "A;B"` | Override the countries detected in the article and script. |
| `--flags off` | Do not fetch or place national flags. |
| `--aspect 9x16\|16x9` | Default renders both. |
| `--seconds 20` | Cap the render — for quick test renders. |
| `--browser msedge` | Required on Windows ARM64. |
| `--count 8` | How many photos to fetch. |
| `--keep-frames` | Keep PNGs for debugging. |

## Windows ARM64

The user is on a Surface Pro X. Playwright ships **no native ARM64 Chromium for Windows**, so
always pass `--browser msedge` there — it drives the ARM64 Edge already installed.
See `collage/SETUP-WINDOWS-ARM64.md`. Never suggest `faster-whisper`: CTranslate2 is x64-only.

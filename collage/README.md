# collage

Vox-style paper-collage explainer videos from a single topic.

```bash
node collage/bin/collage.mjs research "Badshahi Mosque, Lahore"
# write runs/badshahi-mosque-lahore/01-script.md, review it
node collage/bin/collage.mjs assets  badshahi-mosque-lahore
node collage/bin/collage.mjs voice   badshahi-mosque-lahore
node collage/bin/collage.mjs build   badshahi-mosque-lahore
node collage/bin/collage.mjs render  badshahi-mosque-lahore
```

Out come `renders/<slug>.mp4` (1080×1920) and `renders/<slug>-16x9.mp4` (1920×1080), both 30fps,
with voiceover, phrase-synced captions and a credits card naming every image and its licence.

In Claude Code, `/collage <topic>` runs the whole thing.

## How it's put together

| | |
|---|---|
| **Scenes** | HTML/CSS/SVG in `stage/`, rendered by headless Chromium/Edge via Playwright |
| **Frames** | `seek(t)` → screenshot → piped straight into ffmpeg; no CSS animations anywhere |
| **Research** | Wikipedia REST + action API |
| **Photos** | Wikimedia Commons, filtered to PD / CC0 / CC BY / CC BY-SA |
| **Voice** | Kokoro TTS via onnxruntime, or your own recording |
| **Timing** | per-phrase TTS gives exact boundaries; recordings are aligned by pause detection |
| **Style** | `STYLE.md` (prose) + `style.tokens.json` (data, read by the renderer) |

Only one npm dependency: Playwright. Everything else is Node, ffmpeg and a small Python venv
used solely for text-to-speech.

## Why not Remotion

Remotion is source-available, not open source — its licence is headcount-based, and 5.0 requires
a paid Company License at four or more people. It also depends on a Chrome Headless Shell, which
has the same Windows-ARM64 gap described in `SETUP-WINDOWS-ARM64.md`. Plain HTML/CSS/SVG avoids
both, and SVG filters are the right tool for torn edges and halftone anyway.

## Determinism

The renderer has no CSS animations, no transitions and no `requestAnimationFrame`. Every animated
property is computed from `t` inside `seek(t)` and written as an inline style, and all "random"
placement comes from a seeded PRNG. Frame 900 is identical on every run — which is what lets
captions and scene cuts sit exactly on the audio. `test/run-tests.mjs` asserts it.

## Commands

```
doctor    check this machine can run the pipeline
research  "<topic>"        → 00-research.json
assets    <slug>           → 02-assets.json + CREDITS.txt
voice     <slug>           → 03-voice.wav + 04-timing.json
build     <slug>           → 05-scenes.json  (lints both aspects)
lint      <slug>           re-validate
stills    <slug>           a few frames, for a quick look
render    <slug>           → renders/<slug>.mp4
```

Useful flags: `--vo my.wav`, `--voice af_heart`, `--aspect 9x16|16x9`, `--seconds 20`,
`--browser msedge`, `--count 8`, `--keep-frames`, `--lossless`.

## Tests

```bash
node collage/test/run-tests.mjs [slug]
```

Covers licence filtering (including that NC and ND are rejected), caption/scene sync to within
one frame, that nothing is laid out under the caption strip, that every image reaches both
`CREDITS.txt` and the on-screen card, frame-level determinism, and the output's duration,
dimensions and streams.

## Windows on ARM

See `SETUP-WINDOWS-ARM64.md`. Short version: render with `--browser msedge`, because Playwright
ships no native ARM64 Chromium for Windows.

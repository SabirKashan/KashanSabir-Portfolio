# Running this on a Surface Pro X (Windows on ARM)

Short version:

```powershell
powershell -ExecutionPolicy Bypass -File collage\scripts\setup-win-arm64.ps1
```

Then always render with `--browser msedge`, or set `$env:COLLAGE_BROWSER = "msedge"` once per terminal.

---

## What runs natively on ARM64, and what doesn't

Checked against the packages' own published metadata, not documentation.

| Tool | Role | ARM64 status |
|---|---|---|
| Node.js 20+ | pipeline + renderer | **Native.** Official `win-arm64` builds. |
| ffmpeg | encode + mux | **Native.** BtbN publishes `ffmpeg-master-latest-winarm64-gpl.zip`. |
| Microsoft Edge | renders the frames | **Native.** Already on your Surface. |
| Playwright (npm) | drives Edge | Native JS; see the caveat below. |
| `kokoro-onnx` | text-to-speech | **Native.** Pure-Python over `onnxruntime`, `numpy`, `espeakng-loader`, `soundfile` — all publish `win_arm64` wheels. |
| `sherpa-onnx` | optional word timings | **Native.** Publishes `win_arm64` wheels. |
| `faster-whisper` | — | **Not used.** CTranslate2 is x64-only; under emulation it wants AVX2 an SQ1/SQ2 Surface may not have. |

## The one real gap: Playwright's bundled Chromium

Playwright ships **no native ARM64 Chromium for Windows** — there is no Chrome-for-Testing
build for the platform ([playwright#40202](https://github.com/microsoft/playwright/issues/40202)).
`npx playwright install chromium` gets you the x64 build running under emulation: it works,
but it is slow, and frame encoding is already the slowest part of a render.

So we don't use it. We drive the **ARM64 Edge already installed on Windows** instead:

```powershell
node collage\bin\collage.mjs render my-topic --browser msedge
```

Nothing to download, nothing emulated. `--browser chrome` works the same way if you prefer Chrome.

If you ever see a crash in *headed* mode on the `msedge` channel, that is a known Playwright
issue — these renders are headless, so it shouldn't bite. Pin `playwright@1.59` if it does.

## ffmpeg by hand

If you'd rather not let the script do it:

1. Download `ffmpeg-master-latest-winarm64-gpl.zip` from
   [BtbN/FFmpeg-Builds](https://github.com/BtbN/FFmpeg-Builds/releases/tag/latest).
2. Unzip it to `collage\tools\ffmpeg`.
3. Add `collage\tools\ffmpeg\bin` to your PATH.

Check with `collage doctor` — it reports whether the ffmpeg it found is ARM64 or x64.

## Python

Install the **ARM64** build of Python 3.12 (not the x64 one — the x64 build pulls x64 wheels
and runs emulated). Then:

```powershell
cd collage
python -m venv .venv
.venv\Scripts\python -m pip install -r py\requirements.txt
```

The first `collage voice` downloads the Kokoro model (~330 MB) into `collage\models\`, once.

## Checking it all works

```powershell
node collage\bin\collage.mjs doctor --browser msedge
```

Prints a PASS/FAIL line per component, and tells you which ffmpeg and Python architecture you
actually got — the thing most likely to be silently emulated.

## If you skip TTS entirely

Record the narration yourself and pass it in — no Python needed at all:

```powershell
node collage\bin\collage.mjs voice my-topic --vo C:\path\to\my-voice.wav
```

Phrase boundaries are found by detecting the pauses in your recording and matching them to the
script, using ffmpeg alone.

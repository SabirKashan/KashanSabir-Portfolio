"""
Kokoro TTS, one phrase at a time.

Synthesising per phrase is the whole trick: each phrase's exact start and end fall out of
its own audio length, so captions and scene cuts land on the right words with no speech
recognition anywhere in the default pipeline.

Every dependency here resolves to a native Windows ARM64 wheel:
  kokoro-onnx (pure python) -> onnxruntime (win_arm64), numpy (win_arm64),
  espeakng-loader (win_arm64), phonemizer (pure python), soundfile (win_arm64)
"""
import argparse, json, os, sys


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--phrases", required=True, help="JSON file: list of phrase strings")
    ap.add_argument("--outdir", required=True)
    ap.add_argument("--voice", default="af_heart")
    ap.add_argument("--speed", type=float, default=1.0)
    ap.add_argument("--gap", type=float, default=0.18, help="silence after each phrase, seconds")
    ap.add_argument("--out", required=True, help="concatenated wav to write")
    ap.add_argument("--model", default=os.environ.get("KOKORO_MODEL", ""))
    ap.add_argument("--voices", default=os.environ.get("KOKORO_VOICES", ""))
    ap.add_argument("--lang", default="en-us",
                    help="espeak-ng language for phonemisation, e.g. en-us, ur, hi")
    args = ap.parse_args()

    try:
        import numpy as np
        import soundfile as sf
        from kokoro_onnx import Kokoro
    except ImportError as e:
        print(json.dumps({"ok": False, "error": f"missing python package: {e}. "
                                                "pip install -r collage/py/requirements.txt"}))
        return 1

    if not args.model or not os.path.exists(args.model):
        print(json.dumps({"ok": False, "error": f"Kokoro model not found at {args.model!r}"}))
        return 1

    with open(args.phrases, "r", encoding="utf-8") as fh:
        phrases = json.load(fh)

    os.makedirs(args.outdir, exist_ok=True)
    kokoro = Kokoro(args.model, args.voices)

    # Kokoro ships no Urdu voice, but espeak-ng phonemises Urdu and the result is all but
    # identical to Hindi IPA, which a Hindi voice speaks natively. So for anything Kokoro
    # does not take directly we phonemise ourselves and hand it the phonemes.
    tokenizer = None
    if args.lang not in ("en-us", "en-gb"):
        from kokoro_onnx.tokenizer import Tokenizer
        tokenizer = Tokenizer()

    out, cursor, sr = [], 0.0, None
    chunks = []
    for i, text in enumerate(phrases):
        if tokenizer is None:
            samples, sr = kokoro.create(text, voice=args.voice, speed=args.speed, lang=args.lang)
        else:
            ph = tokenizer.phonemize(text, lang=args.lang)
            if not ph.strip():
                raise SystemExit(json.dumps({"ok": False, "error":
                    f"espeak-ng produced no phonemes for phrase {i} in {args.lang!r}: {text!r}. "
                    f"Urdu numerals are dropped silently — use Latin digits."}))
            samples, sr = kokoro.create(ph, voice=args.voice, speed=args.speed, is_phonemes=True)
        samples = np.asarray(samples, dtype="float32")
        # trim near-silence at both ends so timings reflect speech, not encoder padding
        amp = np.abs(samples)
        thresh = max(1e-4, amp.max() * 0.02)
        nz = np.flatnonzero(amp > thresh)
        if nz.size:
            pad = int(0.02 * sr)
            samples = samples[max(0, nz[0] - pad): min(len(samples), nz[-1] + pad)]
        dur = len(samples) / float(sr)
        path = os.path.join(args.outdir, f"{i:03d}.wav")
        sf.write(path, samples, sr)
        out.append({"index": i, "text": text, "file": path,
                    "start": round(cursor, 4), "end": round(cursor + dur, 4),
                    "duration": round(dur, 4)})
        chunks.append(samples)
        cursor += dur + args.gap

    # Concatenate here rather than in ffmpeg: sample counts stay exact, so the phrase
    # boundaries reported below are the true boundaries in the rendered audio.
    gap_samples = np.zeros(int(round(args.gap * sr)), dtype="float32")
    full = []
    for i, c in enumerate(chunks):
        full.append(c)
        if i < len(chunks) - 1:
            full.append(gap_samples)
    audio = np.concatenate(full) if full else np.zeros(1, dtype="float32")
    peak = float(np.abs(audio).max()) or 1.0
    audio = (audio / peak) * 0.89          # consistent loudness between runs
    sf.write(args.out, audio, sr, subtype="PCM_16")

    print(json.dumps({"ok": True, "sampleRate": sr, "gap": args.gap,
                      "out": args.out, "total": round(len(audio) / float(sr), 4),
                      "phrases": out}))
    return 0


if __name__ == "__main__":
    sys.exit(main())

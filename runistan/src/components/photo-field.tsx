"use client";

import { useRef, useState, type ComponentProps } from "react";

const BIG = 3_000_000;
const LONGEST = 1600;

/** Makes a very large picture smaller on the phone, which also saves mobile data. */
async function shrink(input: HTMLInputElement, file: File) {
  try {
    const image = await createImageBitmap(file);
    const scale = Math.min(1, LONGEST / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = image.width * scale;
    canvas.height = image.height * scale;
    canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    // Someone can choose another picture in the meantime.
    if (!blob || input.files?.[0] !== file) return;
    const files = new DataTransfer();
    files.items.add(new File([blob], "screenshot.jpg", { type: "image/jpeg" }));
    input.files = files.files;
  } catch {
    // The server says it when it cannot read the picture.
  }
}

/** Chooses a picture. "onPicture" runs when it is ready to send, and gets null when it was taken out again. */
export function PhotoInput({ onPicture, ...props }: ComponentProps<"input"> & { onPicture?: (input: HTMLInputElement, file: File | null) => void }) {
  const [preview, setPreview] = useState<string | null>(null);

  async function choose(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (preview) URL.revokeObjectURL(preview);
    setPreview(file ? URL.createObjectURL(file) : null);
    onPicture?.(input, null);
    if (file && file.size > BIG) await shrink(input, file);
    const ready = input.files?.[0];
    if (ready) onPicture?.(input, ready);
  }

  return (
    <>
      <input type="file" accept="image/png,image/jpeg,image/webp" className="field" onChange={(event) => void choose(event.currentTarget)} {...props} />
      {/* eslint-disable-next-line @next/next/no-img-element -- a picture that is still on the phone */}
      {preview && <img src={preview} alt="" className="mt-3 max-h-80 rounded-card border border-line" />}
    </>
  );
}

const read = ["day", "km", "time"] as const;
type Numbers = Record<(typeof read)[number], string>;
type Step = "reading" | "readDone" | "readPart" | "readNone";

/**
 * Chooses a screenshot and fills in the "day", "km" and "time" of the same form from it. Whatever goes
 * wrong, the runner can always type the numbers.
 */
export function ScreenshotInput({
  reader,
  texts,
  ...props
}: ComponentProps<"input"> & { reader: (data: FormData) => Promise<(Numbers & { proof: string }) | null>; texts: Record<Step, string> }) {
  const [step, setStep] = useState<Step | null>(null);
  const [proof, setProof] = useState("");
  const latest = useRef(0);

  async function onPicture(input: HTMLInputElement, file: File | null) {
    const turn = ++latest.current;
    setProof("");
    setStep(file ? "reading" : null);
    if (!file || !input.form) return;
    const fields = read.map((name) => ({ name, field: input.form!.elements.namedItem(name) as HTMLInputElement }));
    const before = fields.map(({ field }) => field.value);
    const data = new FormData();
    data.set("screenshot", file);
    const numbers = await reader(data).catch(() => null);
    if (turn !== latest.current) return;
    if (!numbers || read.every((name) => !numbers[name])) return setStep("readNone");
    fields.forEach(({ name, field }, i) => {
      // What the runner typed while we were reading stays.
      if (numbers[name] && field.value === before[i]) field.value = numbers[name];
    });
    setProof(numbers.proof);
    setStep(read.every((name) => numbers[name]) ? "readDone" : "readPart");
  }

  return (
    <>
      <PhotoInput {...props} onPicture={(input, file) => void onPicture(input, file)} />
      <input type="hidden" name="proof" value={proof} />
      <p role="status" className={step ? "mt-3 font-semibold" : undefined}>
        {step && texts[step]}
      </p>
    </>
  );
}

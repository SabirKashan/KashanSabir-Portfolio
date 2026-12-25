"use client";

import { useState, type ComponentProps } from "react";

const BIG = 3_000_000;
const LONGEST = 1600;

/** Chooses a picture. A very large one is made smaller on the phone, which also saves mobile data. */
export function PhotoInput(props: ComponentProps<"input">) {
  const [preview, setPreview] = useState<string | null>(null);

  async function shrink(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (preview) URL.revokeObjectURL(preview);
    setPreview(file ? URL.createObjectURL(file) : null);
    if (!file || file.size <= BIG) return;
    try {
      const image = await createImageBitmap(file);
      const scale = Math.min(1, LONGEST / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = image.width * scale;
      canvas.height = image.height * scale;
      canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
      if (!blob) return;
      const files = new DataTransfer();
      files.items.add(new File([blob], "screenshot.jpg", { type: "image/jpeg" }));
      input.files = files.files;
    } catch {
      // The server says it when it cannot read the picture.
    }
  }

  return (
    <>
      <input type="file" accept="image/png,image/jpeg,image/webp" className="field" onChange={(event) => void shrink(event.currentTarget)} {...props} />
      {/* eslint-disable-next-line @next/next/no-img-element -- a picture that is still on the phone */}
      {preview && <img src={preview} alt="" className="mt-3 max-h-80 rounded-card border border-line" />}
    </>
  );
}

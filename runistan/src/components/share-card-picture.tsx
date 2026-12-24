"use client";

import { useRef } from "react";

interface ShareCardPictureProps {
  src: string;
  fileName: string;
  alt: string;
  shareText: string;
  saveText: string;
  main: boolean;
}

/**
 * The card and its two buttons. "Share" opens the share sheet of the phone with the picture in it. A
 * browser without a share sheet saves the picture instead.
 */
export function ShareCardPicture({ src, fileName, alt, shareText, saveText, main }: ShareCardPictureProps) {
  const image = useRef<HTMLImageElement>(null);
  const save = useRef<HTMLAnchorElement>(null);

  async function share() {
    const file = image.current && (await fileFrom(image.current, fileName));
    if (!file || !navigator.canShare?.({ files: [file] })) {
      save.current?.click();
      return;
    }
    try {
      await navigator.share({ files: [file] });
    } catch (error) {
      // Closing the share sheet is not a problem.
      if (!(error instanceof DOMException && error.name === "AbortError")) save.current?.click();
    }
  }

  return (
    <div className="flex flex-wrap items-start gap-4">
      {/* The server draws this picture for one person, so there is nothing for next/image to improve. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={image} src={src} alt={alt} width={1080} height={1920} loading="lazy" className="h-auto w-44 rounded-card border border-line bg-card" />
      <div className="flex min-w-44 flex-1 flex-col gap-3">
        <button type="button" onClick={share} className={`button ${main ? "button-main" : ""}`}>
          {shareText}
        </button>
        <a ref={save} href={src} download={fileName} className="button">
          {saveText}
        </a>
      </div>
    </div>
  );
}

/** Takes the picture that is already on the page, so nobody pays for a second download. */
async function fileFrom(image: HTMLImageElement, name: string): Promise<File | null> {
  try {
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    canvas.getContext("2d")!.drawImage(image, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    return blob && new File([blob], name, { type: "image/png" });
  } catch {
    return null;
  }
}

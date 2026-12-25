import "server-only";
import { createCanvas, loadImage } from "@napi-rs/canvas";

const kinds = [
  [0x89, 0x50, 0x4e, 0x47], // PNG
  [0xff, 0xd8, 0xff], // JPEG
  [0x52, 0x49, 0x46, 0x46], // WebP
];

interface Wish {
  format: "jpeg" | "png";
  /** The longest side, in pixels. */
  longest: number;
  maxBytes: number;
}

/**
 * Draws a picture that someone sent again. That makes it small, and it leaves out everything else a photo can hold, such as the place where it was taken. Null means
 * that this is not a picture we can read.
 */
export async function readPicture(value: FormDataEntryValue | null, { format, longest, maxBytes }: Wish): Promise<Buffer | null> {
  if (!(value instanceof File) || value.size === 0) return null;
  const data = Buffer.from(await value.arrayBuffer());
  if (!kinds.some((kind) => kind.every((byte, i) => data[i] === byte))) return null;
  // A tiny file can say that it is a gigantic picture, to use up the memory of the server.
  if (data[0] === 0x89 && (data.length < 24 || data.readUInt32BE(16) * data.readUInt32BE(20) > 60_000_000)) return null;
  try {
    const image = await loadImage(data);
    const scale = Math.min(1, longest / Math.max(image.width, image.height));
    const canvas = createCanvas(Math.max(1, Math.round(image.width * scale)), Math.max(1, Math.round(image.height * scale)));
    const draw = canvas.getContext("2d");
    if (format === "jpeg") {
      draw.fillStyle = "#ffffff";
      draw.fillRect(0, 0, canvas.width, canvas.height);
    }
    draw.drawImage(image, 0, 0, canvas.width, canvas.height);
    const small = format === "jpeg" ? await canvas.encode("jpeg", 80) : await canvas.encode("png");
    return small.length > maxBytes ? null : small;
  } catch {
    return null;
  }
}

/** The way the database takes bytes. */
export const asBytea = (picture: Buffer) => `\\x${picture.toString("hex")}`;

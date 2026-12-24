import "server-only";
import { site } from "@/config/site";
import type { Locale } from "@/i18n/config";
import { bigNumber, colours, Picture, type Row } from "./picture";

/** What WhatsApp and Google show with a link. */
export interface Preview {
  /** What the page is about, in the corner. */
  kind?: { text: string; bad?: boolean };
  /** The number that matters most, and the text around it. */
  number?: { text: string; number: string };
  title: string;
  facts: string[];
}

export const previewSize = { width: 1200, height: 630 } as const;

/** Every page has its own picture: a race bib with the name of the page on it. */
export function drawPreview(locale: Locale, { kind, number, title, facts }: Preview): Promise<Uint8Array<ArrayBuffer>> {
  const picture = new Picture(previewSize.width, previewSize.height, locale);
  picture.fill(colours.page);
  picture.bib({ x: 32, y: 32, width: 1136, height: 566 }, { radius: 26, hole: 12, inset: 34 });

  const [x, width] = [104, 992];
  const urdu = locale === "ur";
  const corner = { x, y: 70, width, height: 64 };
  picture.write([{ pieces: [{ text: urdu ? site.nameUr : site.name, size: 48, face: "number" }] }], corner);
  if (kind) {
    const colour = kind.bad ? colours.bad : colours.soft;
    picture.write([{ pieces: [{ text: kind.text, size: 38, face: "strong", colour }] }], corner, "end");
  }

  const rows: Row[] = [];
  if (number) rows.push({ pieces: bigNumber(number.text, number.number, 220, urdu ? 0.3 : 0.45) });
  const size = number ? 82 : urdu ? 92 : 132;
  rows.push(...spaced(picture.wrap({ text: title, size, face: "number" }, width, 2), number ? 32 : 0, 4));
  for (const [i, fact] of facts.entries()) {
    rows.push(...spaced(picture.wrap({ text: fact, size: 40, colour: colours.soft }, width, 2), i === 0 ? 20 : 8, 6));
  }
  picture.write(rows, { x, y: 146, width, height: 412 });
  return picture.png();
}

/** Room above the first line of a text, and between its lines. */
const spaced = (rows: Row[], before: number, between: number) => rows.map((row, i) => ({ ...row, gap: i === 0 ? before : between }));

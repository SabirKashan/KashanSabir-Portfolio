import "server-only";
import { join } from "node:path";
import { createCanvas, GlobalFonts, type Canvas, type SKRSContext2D } from "@napi-rs/canvas";
import { directionOf, type Locale } from "@/i18n/config";

/** The same values as in src/app/globals.css. */
export const colours = {
  page: "#e9eff5",
  card: "#ffffff",
  ink: "#0b1f4b",
  soft: "#43537a",
  line: "#b9c6d8",
  main: "#ffb000",
  bad: "#c6362c",
} as const;

const fonts = {
  number: "BarlowCondensed-Bold.ttf",
  text: "Barlow-Medium.ttf",
  strong: "Barlow-SemiBold.ttf",
  urdu: "NotoNastaliqUrdu.ttf",
} as const;

for (const [face, file] of Object.entries(fonts)) {
  const path = join(process.cwd(), "assets/fonts", file);
  if (!GlobalFonts.registerFromPath(path, `picture ${face}`)) throw new Error(`Could not read the font ${path}`);
}

/** A few words in one size. */
export interface Piece {
  text: string;
  size: number;
  face?: "number" | "text" | "strong";
  colour?: string;
}

/** Pieces next to each other on one line, such as a large "5:30" and a small "PM". */
export interface Row {
  pieces: Piece[];
  /** Room above this row. */
  gap?: number;
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const resize = ({ pieces, gap = 0 }: Row, by: number): Row => ({
  gap: gap * by,
  pieces: pieces.map(({ text, size, face, colour }) => ({ text, size: size * by, face, colour })),
});

const isUrdu = (text: string) => /[\u0600-\u06ff]/.test(text);

/** A canvas with the fonts of the app, which knows how to write in English and in Urdu. */
export class Picture {
  private readonly canvas: Canvas;
  readonly draw: SKRSContext2D;

  constructor(
    readonly width: number,
    readonly height: number,
    readonly locale: Locale,
  ) {
    this.canvas = createCanvas(width, height);
    this.draw = this.canvas.getContext("2d");
    this.draw.textAlign = "left";
    this.draw.lang = locale;
  }

  fill(colour: string) {
    this.draw.fillStyle = colour;
    this.draw.fillRect(0, 0, this.width, this.height);
  }

  /** The race bib: a white card with a pin hole in each corner. What is behind it shows through the holes. */
  bib({ x, y, width, height }: Box, { radius, hole, inset }: { radius: number; hole: number; inset: number }) {
    const { draw } = this;
    const holes = [x + inset, x + width - inset].flatMap((left) => [y + inset, y + height - inset].map((top) => [left, top]));
    draw.beginPath();
    draw.roundRect(x, y, width, height, radius);
    for (const [left, top] of holes) {
      draw.moveTo(left + hole, top);
      draw.arc(left, top, hole, 0, Math.PI * 2);
    }
    draw.fillStyle = colours.card;
    draw.fill("evenodd");
    draw.strokeStyle = colours.line;
    draw.lineWidth = 2;
    draw.stroke();
  }

  /** The line where a runner tears off the strip at the bottom of a bib. */
  tearLine({ x, y, width }: Omit<Box, "height">) {
    const { draw } = this;
    draw.save();
    draw.strokeStyle = colours.line;
    draw.lineWidth = 4;
    draw.setLineDash([16, 12]);
    draw.beginPath();
    draw.moveTo(x, y);
    draw.lineTo(x + width, y);
    draw.stroke();
    draw.restore();
  }

  private use({ face = "text", size }: Omit<Piece, "text">) {
    // Barlow has no Urdu letters, so those come from the second font.
    this.draw.font = `${size}px "picture ${face}", "picture urdu"`;
    this.draw.direction = directionOf(this.locale);
  }

  /** How wide a piece is, and how far its letters go above and under the line. */
  private measure(piece: Piece) {
    const { text, size } = piece;
    this.use(piece);
    const { width, actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = this.draw.measureText(text);
    // Lines of Barlow get the same height whatever their letters are. Nastaliq climbs with every letter
    // of a word, so there the real height counts.
    if (isUrdu(text)) return { width, up: Math.max(up, size * 0.75), down: Math.max(down, size * 0.3) };
    return { width, up: size * 0.74, down: size * (/^[\d:.,\s]+$/.test(text) ? 0.02 : 0.22) };
  }

  private measureRow({ pieces: raw, gap = 0 }: Row) {
    const pieces = raw.map((piece) => ({ ...piece, ...this.measure(piece) }));
    // A small word next to a large number stands a little apart from it.
    const space = Math.min(...raw.map(({ size }) => size)) * 0.28;
    return {
      pieces,
      gap,
      space,
      length: pieces.reduce((sum, piece) => sum + piece.width, space * (pieces.length - 1)),
      up: Math.max(...pieces.map(({ up }) => up)),
      down: Math.max(...pieces.map(({ down }) => down)),
    };
  }

  private breakLines(piece: Piece, width: number): string[] {
    const lines: string[] = [];
    for (const word of piece.text.trim().split(/\s+/)) {
      const longer = `${lines.at(-1)} ${word}`;
      if (lines.length > 0 && this.measure({ ...piece, text: longer }).width <= width) lines[lines.length - 1] = longer;
      else lines.push(word);
    }
    return lines;
  }

  /** Breaks a text into rows of about the same length. A long text gets smaller, and then it is cut. */
  wrap(piece: Piece, width: number, most: number): Row[] {
    let size = piece.size;
    let lines = this.breakLines(piece, width);
    while (lines.length > most && size > piece.size * 0.6) {
      size -= piece.size * 0.05;
      lines = this.breakLines({ ...piece, size }, width);
    }
    if (lines.length > most) {
      lines = [...lines.slice(0, most - 1), `${lines[most - 1].replace(/.{1,2}$/, "")}…`];
    } else {
      for (let narrow = width * 0.95; narrow > width * 0.4; narrow -= width * 0.05) {
        const tighter = this.breakLines({ ...piece, size }, narrow);
        if (tighter.length > lines.length || tighter.some((text) => this.measure({ ...piece, size, text }).width > narrow)) break;
        lines = tighter;
      }
    }
    // One very long word still has to fit, and all lines stay the same size.
    const longest = Math.max(...lines.map((text) => this.measure({ ...piece, size, text }).width));
    size *= Math.min(1, width / longest);
    return lines.map((text) => ({ pieces: [{ ...piece, size, text }] }));
  }

  /** Draws rows under each other, in the middle of the height of the box. What does not fit gets smaller. */
  write(rows: Row[], box: Box, align: "start" | "center" | "end" = "start"): void {
    const { x, y, width, height } = box;
    const measured = rows.map((row) => {
      const { length } = this.measureRow(row);
      return this.measureRow(length > width ? resize(row, width / length) : row);
    });
    const total = measured.reduce((sum, { gap, up, down }) => sum + gap + up + down, 0);
    // The last little bit of room is for rounding.
    if (total > height + 1) return this.write(measured.map((row) => resize(row, height / total)), box, align);

    const isRtl = directionOf(this.locale) === "rtl";
    let top = y + (height - total) / 2;
    for (const { pieces, gap, space, length, up, down } of measured) {
      top += gap + up;
      const atLeft = (align === "start") !== isRtl;
      let left = align === "center" ? x + (width - length) / 2 : atLeft ? x : x + width - length;
      for (const piece of isRtl ? pieces.toReversed() : pieces) {
        this.use(piece);
        this.draw.fillStyle = piece.colour ?? colours.ink;
        this.draw.fillText(piece.text, left, top);
        left += piece.width + space;
      }
      top += down;
    }
  }

  async png(): Promise<Uint8Array<ArrayBuffer>> {
    return new Uint8Array(await this.canvas.encode("png"));
  }
}

/** Splits "5:30 PM" into a large 5:30 and a small PM. In Urdu there can be a small word on both sides. */
export function bigNumber(text: string, number: string, size: number, small = 0.5): Piece[] {
  const at = text.indexOf(number);
  const word = (value: string): Piece[] => (value.trim() ? [{ text: value.trim(), size: size * small, face: "number" }] : []);
  return [...word(text.slice(0, at)), { text: number, size, face: "number" }, ...word(text.slice(at + number.length))];
}

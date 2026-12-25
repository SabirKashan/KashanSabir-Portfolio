import "server-only";
import { site } from "@/config/site";
import type { Locale } from "@/i18n/config";
import { colours, Picture } from "./picture";

export interface ShareCard {
  race: string;
  date: string;
  time: string;
  distance: string;
  rank: string | null;
  runner: string;
  /** The address of the runner's page. For a private page it is the address of the site. */
  link: string;
}

export const shareCardSize = { width: 1080, height: 1920 } as const;

/** The lanes of the track are a little lighter than the ground. */
const laneColour = "#1a3166";

/**
 * A picture for an Instagram or WhatsApp story. Instagram puts its own buttons over the first 250 and
 * the last 340 pixels, so everything that matters stays between them.
 */
export function drawShareCard(locale: Locale, card: ShareCard): Promise<Uint8Array<ArrayBuffer>> {
  const picture = new Picture(shareCardSize.width, shareCardSize.height, locale);
  picture.fill(colours.ink);
  drawTrack(picture);

  const name = { text: locale === "ur" ? site.nameUr : site.name, size: 76, face: "number", colour: colours.card } as const;
  picture.write([{ pieces: [name] }], { x: 0, y: 250, width: picture.width, height: 90 }, "center");

  const bib = { x: 70, y: 360, width: 940, height: 1210 };
  picture.bib(bib, { radius: 40, hole: 19, inset: 58 });
  const inside = { x: bib.x + 70, width: bib.width - 140 };
  const betweenHoles = { x: bib.x + 100, width: bib.width - 200 };
  const tearAt = 1262;

  picture.write(
    [
      ...picture.wrap({ text: card.race, size: 100, face: "number" }, betweenHoles.width, 3),
      { pieces: [{ text: card.date, size: 44, colour: colours.soft }], gap: 14 },
      { pieces: [{ text: card.time, size: 420, face: "number" }], gap: 76 },
      { pieces: [{ text: card.distance, size: 84, face: "number" }], gap: 62 },
      ...(card.rank ? [{ pieces: [{ text: card.rank, size: 48, colour: colours.soft }], gap: 8 }] : []),
    ],
    { ...inside, y: bib.y + 36, height: tearAt - bib.y - 48 },
    "center",
  );

  picture.tearLine({ x: bib.x + 40, y: tearAt, width: bib.width - 80 });
  picture.write(
    [
      ...picture.wrap({ text: card.runner, size: 104, face: "number" }, betweenHoles.width, 2),
      { pieces: [{ text: card.link, size: 44, colour: colours.soft }], gap: 18 },
    ],
    { ...betweenHoles, y: tearAt + 20, height: bib.y + bib.height - tearAt - 50 },
    "center",
  );
  return picture.png();
}

/** The lanes of a running track, behind the bib. */
export function drawTrack({ draw, width, height }: Picture) {
  draw.save();
  draw.strokeStyle = laneColour;
  draw.lineWidth = 8;
  for (let lane = 0; lane < 14; lane++) {
    draw.beginPath();
    draw.arc(width * 1.25, height * 0.98, 420 + lane * 118, 0, Math.PI * 2);
    draw.stroke();
  }
  draw.restore();
}

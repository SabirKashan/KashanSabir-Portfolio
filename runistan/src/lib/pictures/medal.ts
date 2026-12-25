import "server-only";
import { loadImage } from "@napi-rs/canvas";
import { site } from "@/config/site";
import type { Locale } from "@/i18n/config";
import { textOn } from "@/lib/colour";
import { colours, Picture } from "./picture";
import { drawTrack, shareCardSize } from "./share-card";

export interface Medal {
  name: string;
  brand: string;
  /** The colour of the brand, for the ribbon and the ring. */
  colour: string;
  logo: Uint8Array | null;
  goal: string;
  finisher: string;
  runner: string;
  date: string;
}

/** A medal on a ribbon, in the shape of a story. What matters stays between the buttons of Instagram. */
export async function drawMedal(locale: Locale, medal: Medal): Promise<Uint8Array<ArrayBuffer>> {
  const picture = new Picture(shareCardSize.width, shareCardSize.height, locale);
  const { draw, width } = picture;
  picture.fill(colours.ink);
  drawTrack(picture);
  const [x, y, radius] = [width / 2, 930, 390];

  // Both ends of the ribbon run up and out of the picture. A white edge keeps a dark ribbon visible.
  for (const side of [-1, 1]) {
    draw.beginPath();
    draw.moveTo(x + side * 330, -20);
    draw.lineTo(x + side * 90, -20);
    draw.lineTo(x - side * 60, y - radius + 30);
    draw.lineTo(x + side * 110, y - radius + 30);
    draw.closePath();
    draw.fillStyle = medal.colour;
    draw.fill();
    draw.strokeStyle = colours.card;
    draw.lineWidth = 8;
    draw.stroke();
  }

  const circle = (size: number, colour: string) => {
    draw.beginPath();
    draw.arc(x, y, size, 0, Math.PI * 2);
    draw.fillStyle = colour;
    draw.fill();
  };
  circle(radius, colours.main);
  circle(radius - 22, colours.ink);
  circle(radius - 30, medal.colour);
  circle(radius - 74, colours.card);

  const inside = { x: x - 235, width: 470 };
  if (medal.logo) {
    const logo = await loadImage(Buffer.from(medal.logo));
    const scale = Math.min(240 / logo.width, 120 / logo.height);
    draw.drawImage(logo, x - (logo.width * scale) / 2, y - 235 + (120 - logo.height * scale) / 2, logo.width * scale, logo.height * scale);
  } else {
    picture.write([{ pieces: [{ text: medal.brand, size: 60, face: "strong", colour: colours.soft }] }], { x: x - 150, width: 300, y: y - 225, height: 100 }, "center");
  }
  picture.write([{ pieces: [{ text: medal.goal, size: 150, face: "number" }] }], { ...inside, y: y - 100, height: 190 }, "center");
  picture.write([{ pieces: [{ text: medal.finisher, size: 60, face: "strong", colour: colours.soft }] }], { x: x - 160, width: 320, y: y + 105, height: 110 }, "center");

  const label = { x: 90, y: 1370, width: width - 180, height: 90 };
  draw.beginPath();
  draw.roundRect(label.x, label.y, label.width, label.height, 14);
  draw.fillStyle = medal.colour;
  draw.fill();
  draw.strokeStyle = colours.card;
  draw.lineWidth = 4;
  draw.stroke();
  picture.write([{ pieces: [{ text: medal.name, size: 56, face: "number", colour: textOn(medal.colour) }] }], { ...label, x: label.x + 24, width: label.width - 48 }, "center");
  picture.write(
    [
      ...picture.wrap({ text: medal.runner, size: 80, face: "number", colour: colours.card }, width - 200, 1),
      { pieces: [{ text: `${medal.date} · ${locale === "ur" ? site.nameUr : site.name}`, size: 40, colour: colours.line }], gap: 10 },
    ],
    { x: 100, y: 1500, width: width - 200, height: 220 },
    "center",
  );
  return picture.png();
}

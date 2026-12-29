import { skylineOf } from "@/lib/skylines";

/** A bib that a runner makes in the browser. The name never leaves the phone. */
export interface RunnerBib {
  site: string;
  race: string;
  city: string;
  goalLabel: string;
  goal: string;
  facts: string;
  name: string;
  note: string;
  look: Look;
  urdu: boolean;
  /** The font lists of the page, for numbers and names, and for small text. */
  fonts: { number: string; text: string };
}

export const looks = ["navy", "amber", "green"] as const;
export type Look = (typeof looks)[number];

/** The same colours as in src/app/globals.css. */
const colours: Record<Look, { ground: string; band: string; onGround: string; onBand: string; far: string; near: string }> = {
  navy: { ground: "#0b1f4b", band: "#ffb000", onGround: "#ffffff", onBand: "#0b1f4b", far: "#142b5c", near: "#34528f" },
  amber: { ground: "#ffb000", band: "#0b1f4b", onGround: "#0b1f4b", onBand: "#ffffff", far: "#f2a200", near: "#c98500" },
  green: { ground: "#1a7a4d", band: "#0b1f4b", onGround: "#ffffff", onBand: "#ffffff", far: "#166b43", near: "#0f5232" },
};
export const groundOf = (look: Look) => colours[look].ground;
const ink = "#0b1f4b";
const soft = "#43537a";

export const bibSize = { width: 1080, height: 1350 } as const;

export function drawRunnerBib(draw: CanvasRenderingContext2D, bib: RunnerBib) {
  const { width, height } = bibSize;
  const { ground, band, onGround, onBand, ...shades } = colours[bib.look];
  draw.save();
  draw.clearRect(0, 0, width, height);
  draw.fillStyle = ground;
  draw.fillRect(0, 0, width, height);
  draw.textAlign = "center";
  draw.textBaseline = "middle";

  /** One line in the middle, as large as fits. */
  const write = (text: string, y: number, size: number, most: number, colour: string, face: "number" | "text" = "number", weight = face === "number" ? 700 : 600) => {
    draw.direction = /[\u0600-\u06ff]/.test(text) ? "rtl" : "ltr";
    const font = (px: number) => `${weight} ${px}px ${bib.fonts[face]}`;
    draw.font = font(size);
    const wide = draw.measureText(text).width;
    if (wide > most) draw.font = font((size * most) / wide);
    draw.fillStyle = colour;
    draw.fillText(text, width / 2, y);
  };

  // The lanes of a track, and the city at the foot.
  draw.strokeStyle = onGround;
  draw.globalAlpha = 0.1;
  draw.lineWidth = 7;
  for (let radius = 260; radius < 1500; radius += 95) {
    draw.beginPath();
    draw.arc(width * 1.1, height * 0.86, radius, 0, Math.PI * 2);
    draw.stroke();
  }
  draw.globalAlpha = 1;
  const { far, near, gap } = skylineOf(bib.city);
  draw.save();
  draw.translate(0, height - 420);
  draw.scale(width / 600, width / 600);
  for (const [shape, shade] of [[far, shades.far], [near, shades.near], [gap, shades.far]]) {
    draw.fillStyle = shade;
    draw.fill(new Path2D(shape));
  }
  draw.restore();
  draw.fillStyle = ground;
  draw.fillRect(0, height - 60, width, 60);

  write(bib.site, 82, bib.urdu ? 56 : 76, 800, onGround);

  const card = { x: 70, y: 160, width: 940, height: 830, radius: 36 };
  draw.beginPath();
  draw.roundRect(card.x, card.y, card.width, card.height, card.radius);
  draw.fillStyle = "#ffffff";
  draw.fill();
  draw.beginPath();
  draw.roundRect(card.x, card.y, card.width, 150, [card.radius, card.radius, 0, 0]);
  draw.fillStyle = band;
  draw.fill();
  draw.fillStyle = ground;
  for (const x of [card.x + 48, card.x + card.width - 48]) {
    for (const y of [card.y + 48, card.y + card.height - 48]) {
      draw.beginPath();
      draw.arc(x, y, 17, 0, Math.PI * 2);
      draw.fill();
    }
  }

  write(bib.race, card.y + 78, 74, card.width - 190, onBand);
  write(bib.goalLabel, card.y + 212, 42, 700, soft, "text");
  write(bib.goal, card.y + 392, 350, card.width - 110, ink);
  write(bib.facts, card.y + 570, 44, card.width - 120, soft, "text");
  draw.strokeStyle = "#b9c6d8";
  draw.lineWidth = 5;
  draw.setLineDash([18, 14]);
  draw.beginPath();
  draw.moveTo(card.x + 40, card.y + 630);
  draw.lineTo(card.x + card.width - 40, card.y + 630);
  draw.stroke();
  draw.setLineDash([]);
  write(bib.name, card.y + 730, /[\u0600-\u06ff]/.test(bib.name) ? 84 : 128, card.width - 210, ink);

  write(bib.note, height - 28, 27, width - 80, onGround, "text");
  draw.restore();
}

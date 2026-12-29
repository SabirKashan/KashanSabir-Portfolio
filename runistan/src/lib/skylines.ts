/**
 * What a city is known for, as flat shapes on a field of 600 by 200 with the ground at 200. The same shapes
 * stand on the pages and in the picture of a bib. "far" lies behind "near", and "gap" is a door or a clock in it.
 * Every shape of "near" runs clockwise, so shapes that overlap never cut each other.
 */
interface Skyline {
  far: string;
  near: string;
  gap: string;
}

const box = (x: number, width: number, height: number, bottom = 200) => `M${x} ${bottom}v-${height}h${width}v${height}z`;
const boxes = (list: [x: number, width: number, height: number][]) => list.map((one) => box(...one)).join("");
/** A thin tower with a point. */
const minaret = (x: number, height: number, half = 4) =>
  `M${x - half} 200L${x - half + 1} ${200 - height + 26}L${x} ${200 - height}L${x + half - 1} ${200 - height + 26}L${x + half} 200z`;
/** A pointed dome on a flat line. */
const dome = (x: number, radius: number, base: number) =>
  `M${x - radius} ${base}C${x - radius * 1.2} ${base - radius * 0.9} ${x - radius * 0.3} ${base - radius * 1.1} ${x} ${base - radius * 1.55}C${x + radius * 0.3} ${base - radius * 1.1} ${x + radius * 1.2} ${base - radius * 0.9} ${x + radius} ${base}z`;
const pine = (x: number, height: number) => {
  const w = height * 0.24;
  const top = 200 - height;
  return `M${x} ${top}L${x + w * 0.6} ${top + height * 0.36}H${x + w * 0.3}L${x + w * 0.85} ${top + height * 0.64}H${x + w * 0.45}L${x + w} ${top + height * 0.9}H${x + 3}V200H${x - 3}V${top + height * 0.9}H${x - w}L${x - w * 0.45} ${top + height * 0.64}H${x - w * 0.85}L${x - w * 0.3} ${top + height * 0.36}H${x - w * 0.6}z`;
};

const margalla = "M0 200V128L48 104L92 122L150 78L206 112L262 70L318 104L372 62L436 108L488 84L540 112L600 90V200z";

export const skylines = {
  // The Faisal Mosque below the Margalla hills.
  islamabad: {
    far: margalla,
    near: `M200 200L300 88L400 200z${[196, 226, 374, 404].map((x) => minaret(x, 168, 5)).join("")}M170 200v-10h260v10z${pine(40, 46)}${pine(66, 34)}${pine(96, 52)}${pine(500, 50)}${pine(530, 36)}${pine(562, 56)}`,
    gap: "M262 190L300 122L338 190zM299 88h2v34h-2z",
  },
  rawalpindi: {
    far: margalla,
    near: `${boxes([[0, 46, 44], [52, 34, 66], [92, 50, 38], [148, 30, 58], [184, 62, 46], [354, 58, 50], [418, 36, 70], [460, 52, 40], [518, 34, 60], [558, 42, 46]])}M276 200V84h48V200zM268 84v-8h64v8zM280 76v-14h40v14z${dome(300, 18, 62)}`,
    gap: "M300 96a15 15 0 1 0 .1 0z",
  },
  // The Minar-e-Pakistan next to the Badshahi Mosque.
  lahore: {
    far: boxes([[0, 60, 40], [66, 40, 58], [112, 52, 34], [450, 44, 50], [500, 38, 70], [544, 56, 42]]),
    near: `M424 200L432 172H488L496 200zM440 172L446 158H474L480 172zM451 158L456 52H464L469 158zM448 66V60H472V66zM454 52C454 44 460 42 460 24C460 42 466 44 466 52z${box(110, 230, 52)}${box(196, 58, 74)}${dome(158, 21, 148)}${dome(225, 28, 126)}${dome(292, 21, 148)}${minaret(96, 142, 8)}${minaret(354, 142, 8)}`,
    gap: "M213 200v-34q0-16 12-24q12 8 12 24v34zM150 200v-20q0-9 8-13q8 4 8 13v20zM284 200v-20q0-9 8-13q8 4 8 13v20z",
  },
  // The tomb of Quaid-e-Azam, with the sea in front of the towers.
  karachi: {
    far: boxes([[14, 34, 70], [54, 26, 104], [86, 40, 62], [132, 30, 128], [168, 34, 80], [400, 32, 92], [438, 26, 136], [470, 42, 74], [518, 28, 110], [552, 40, 66]]),
    near: `M238 178L252 104H348L362 178z${dome(300, 42, 104)}M298 44v-16h4v16zM206 200v-10h16v-12h156v12h16v10zM0 200v-10q12-9 24 0t24 0t24 0t24 0t24 0t24 0t24 0h26v10zM406 200v-10h26q12-9 24 0t24 0t24 0t24 0t24 0t24 0t24 0v10z`,
    gap: "M282 178v-30q0-18 18-28q18 10 18 28v30z",
  },
  "nathia-gali": {
    far: "M0 200V120L70 60L120 96L190 30L262 92L330 44L404 100L470 52L540 96L600 66V200z",
    near: [20, 52, 88, 118, 156, 196, 232, 274, 312, 350, 392, 428, 470, 506, 544, 582].map((x, i) => pine(x, [70, 96, 62, 104, 80, 58, 92, 66, 100, 74, 60, 98, 72, 106, 64, 88][i])).join(""),
    gap: "",
  },
} as const satisfies Record<string, Skyline>;

/** A city without shapes of its own gets the hills. */
export const skylineOf = (city: string): Skyline =>
  Object.hasOwn(skylines, city) ? skylines[city as keyof typeof skylines] : { far: margalla, near: skylines["nathia-gali"].near, gap: "" };

const light = (part: string) => {
  const value = parseInt(part, 16) / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};

/** How bright a colour such as "#ffb000" is, from 0 to 1, as WCAG counts it. */
export function luminance(colour: string): number {
  const [r, g, b] = [colour.slice(1, 3), colour.slice(3, 5), colour.slice(5, 7)].map(light);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

const ink = "#0b1f4b";
const white = "#ffffff";

/** The colour of a brand can be anything, so the text on it is white or navy, whichever reads better. */
export const textOn = (colour: string): string =>
  contrast(luminance(colour), luminance(white)) >= contrast(luminance(colour), luminance(ink)) ? white : ink;

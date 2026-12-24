import localFont from "next/font/local";

const barlow = localFont({
  src: [
    { path: "../fonts/barlow-400.woff2", weight: "400" },
    { path: "../fonts/barlow-600.woff2", weight: "600" },
  ],
  variable: "--font-barlow",
});

const condensed = localFont({
  src: "../fonts/barlow-condensed-700.woff2",
  weight: "700",
  variable: "--font-condensed",
});

// Without a fallback font, because that one would also take the Latin letters, which belong to Barlow.
const nastaliq = localFont({
  src: "../fonts/nastaliq-400.woff2",
  variable: "--font-nastaliq",
  preload: false,
  adjustFontFallback: false,
});

/** Only the four letters of the word "اردو" on the language switch. English pages need no more. */
const urduLabel = localFont({
  src: "../fonts/urdu-label.woff2",
  variable: "--font-urdu-label",
  preload: false,
  adjustFontFallback: false,
});

export const fontVariables = [barlow, condensed, nastaliq, urduLabel].map(({ variable }) => variable).join(" ");

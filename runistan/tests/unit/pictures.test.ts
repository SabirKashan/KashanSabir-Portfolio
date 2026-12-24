import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Locale } from "@/i18n/config";
import { colours } from "@/lib/pictures/picture";
import { drawPreview, previewSize, type Preview } from "@/lib/pictures/preview";
import { drawShareCard, shareCardSize, type ShareCard } from "@/lib/pictures/share-card";

/** To look at the pictures: PICTURES=/some/folder npx vitest run tests/unit/pictures.test.ts */
const folder = process.env.PICTURES;
function keep(name: string, png: Uint8Array) {
  if (!folder) return;
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, `${name}.png`), png);
}

/** The width and height that are written in the PNG file itself. */
function sizeOf(png: Uint8Array) {
  const bytes = Buffer.from(png);
  expect(bytes.subarray(0, 8).toString("latin1")).toBe("\x89PNG\r\n\x1a\n");
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

const card: ShareCard = {
  race: "Test Marathon 2027",
  date: "17 January 2027",
  time: "24:58",
  distance: "5K",
  rank: "Overall rank 37",
  runner: "Test Runner",
  link: "example.org/r/test-runner",
};
const cards: Record<string, [Locale, ShareCard]> = {
  "card-short": ["en", card],
  "card-long": [
    "en",
    {
      ...card,
      race: "Test Hills International Mountain Trail Running Festival and Family Weekend 2027",
      time: "12:41:07",
      distance: "Longer than a full marathon",
      rank: null,
      runner: "A Test Runner With A Very Long Name That Goes On And On",
      link: "a-very-long-address.example.org/r/a-very-long-handle-of-30-chars",
    },
  ],
  "card-urdu": [
    "ur",
    { ...card, time: "1:52:07", date: "17 جنوری 2027", distance: "ہاف میراتھن", rank: "مجموعی پوزیشن 37", runner: "فاطمہ علی" },
  ],
  "card-one-word": ["en", { ...card, runner: "x".repeat(60) }],
};

const previews: Record<string, [Locale, Preview]> = {
  "preview-race": [
    "en",
    {
      kind: { text: "Race day" },
      number: { text: "17 Jan 2027", number: "17" },
      title: "Test Marathon 2027",
      facts: ["Test Park, Islamabad", "Kids · 5K · 10K · Half · Full"],
    },
  ],
  "preview-month": [
    "en",
    { kind: { text: "Date not confirmed" }, number: { text: "September 2027", number: "September" }, title: "Test Trail 2027", facts: ["Nathia Gali"] },
  ],
  "preview-run": [
    "en",
    {
      kind: { text: "This run is cancelled", bad: true },
      number: { text: "5:30 PM", number: "5:30" },
      title: "Test Intervals",
      facts: ["Monday 28 December · Test Club", "Test Park"],
    },
  ],
  "preview-run-urdu": [
    "ur",
    {
      kind: { text: "ہفتہ وار دوڑ" },
      number: { text: "شام 5:30 بجے", number: "5:30" },
      title: "Test Intervals",
      facts: ["پیر 28 دسمبر · Test Club", "Test Park"],
    },
  ],
  "preview-text": ["en", { title: "Races, club runs and results in Pakistan", facts: ["See the next races and this week's free club runs. No app to install. No sign-in to look around."] }],
  "preview-text-urdu": ["ur", { title: "پاکستان میں ریسیں، کلبوں کی دوڑیں اور نتائج", facts: ["اگلی ریسیں اور اس ہفتے کی مفت دوڑیں دیکھیں۔"] }],
};

describe("the share card", () => {
  it.each(Object.entries(cards))("is a PNG of 1080 x 1920: %s", async (name, [locale, content]) => {
    const png = await drawShareCard(locale, content);
    keep(name, png);
    expect(sizeOf(png)).toEqual({ width: 1080, height: 1920 });
    expect(shareCardSize).toEqual({ width: 1080, height: 1920 });
    // Slow mobile data: a story picture may not be heavy.
    expect(png.byteLength).toBeLessThan(400_000);
  });

  it("changes with what is on it", async () => {
    const one = await drawShareCard("en", card);
    const other = await drawShareCard("en", { ...card, time: "24:59" });
    expect(Buffer.compare(Buffer.from(one), Buffer.from(other))).not.toBe(0);
  });
});

describe("the preview of a page", () => {
  it.each(Object.entries(previews))("is a PNG of 1200 x 630 that WhatsApp accepts: %s", async (name, [locale, content]) => {
    const png = await drawPreview(locale, content);
    keep(name, png);
    expect(sizeOf(png)).toEqual(previewSize);
    expect(png.byteLength).toBeLessThan(300_000);
  });
});

it("draws with the colours of the pages", () => {
  const css = readFileSync("src/app/globals.css", "utf8");
  for (const [name, value] of Object.entries(colours)) expect(css).toContain(`--color-${name}: ${value};`);
});

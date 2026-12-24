import { globSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { localePath } from "@/i18n/config";
import en from "@/i18n/messages/en.json";
import ur from "@/i18n/messages/ur.json";
import { createTranslate } from "@/i18n/translate";

function flatten(value: object, prefix = ""): [string, string][] {
  return Object.entries(value).flatMap(([key, child]) =>
    typeof child === "string" ? [[prefix + key, child] as [string, string]] : flatten(child, `${prefix}${key}.`),
  );
}
const english = new Map(flatten(en));
const urdu = new Map(flatten(ur));

describe("the translation files", () => {
  it("have the same texts", () => {
    expect([...urdu.keys()]).toEqual([...english.keys()]);
  });

  it("use the same values in every text", () => {
    const values = (text: string) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort();
    for (const [key, text] of english) {
      if (key.startsWith("time.") || key.startsWith("data.")) continue;
      expect(values(urdu.get(key)!), key).toEqual(values(text));
    }
  });

  it("have no empty text, emoji or em dash", () => {
    for (const [key, text] of [...english, ...urdu]) {
      expect(text.trim(), key).not.toBe("");
      expect(text, key).not.toMatch(/[\p{Extended_Pictographic}\u2014]/u);
    }
  });

  it("keep 13°C in the right order in Urdu", () => {
    const degrees = [...urdu].filter(([, text]) => text.includes("°C"));
    expect(degrees.length).toBeGreaterThan(0);
    for (const [key, text] of degrees) expect(text, key).toMatch(/\u2066[^\u2066\u2069]*°C\u2069/);
  });

  it("have no text that the app does not use", () => {
    const code = globSync("src/**/*.{ts,tsx}").map((file) => readFileSync(file, "utf8")).join("\n");
    const whole = new Set([...code.matchAll(/"([a-z]\w*(?:\.\w+)+)"/gi)].map(([, key]) => key));
    // `level.${name}` uses every text in "level".
    const patterns = [...code.matchAll(/`([a-z]\w*\.[^`\n]*\$\{[^`\n]*)`/gi)].map(
      ([, key]) => new RegExp(`^${key.replaceAll(".", "\\.").replace(/\$\{[^}]*\}/g, "\\w+")}$`),
    );
    const isUsed = (key: string) => whole.has(key) || patterns.some((pattern) => pattern.test(key));
    const unused = [...english.keys()]
      // The plural forms belong to one text. The texts under "data" come from the database.
      .map((key) => key.replace(/\.(one|other)$/, ""))
      .filter((key) => !key.startsWith("data.") && !isUsed(key) && !isUsed(`${key}.other`));
    expect(unused).toEqual([]);
  });

  it("are really translated into Urdu", () => {
    const same = [...english].filter(([key, text]) => urdu.get(key) === text).map(([key]) => key);
    expect(same).toEqual([
      "date.full", "date.medium", "date.short", "date.plain", "date.monthYear",
      "distance.5k", "distance.10k", "distanceShort.5k", "distanceShort.10k", "bestTime.aqi",
    ]);
  });
});

describe("translate", () => {
  const [t, u] = [createTranslate("en"), createTranslate("ur")];

  it("fills in values and picks the right plural", () => {
    expect(t("runs.people", { count: 1 })).toBe("1 person is coming");
    expect(t("runs.people", { count: 1200 })).toBe("1,200 people are coming");
    expect(t("fee.range", { min: 3000, max: 4000 })).toBe("PKR 3,000 to 4,000");
  });

  it("keeps an English name in one piece in an Urdu sentence", () => {
    expect(u("clubs.nextRun")).toBe("اگلی دوڑ");
    expect(u("results.noneFound", { query: "Ali Khan" })).toContain("\u2068Ali Khan\u2069");
  });

  it("translates known texts from the database and leaves the rest alone", () => {
    expect(u.data("Half marathon")).toBe("ہاف میراتھن");
    expect(u.data("10K")).toBe("10K");
  });

  it("fails loudly when a value is missing", () => {
    expect(() => t("fee.from")).toThrow(/needs a value/);
  });
});

describe("addresses", () => {
  it("puts Urdu pages under /ur", () => {
    expect(localePath("en", "/races?city=lahore")).toBe("/races?city=lahore");
    expect(localePath("ur", "/races?city=lahore")).toBe("/ur/races?city=lahore");
    expect(localePath("ur", "/")).toBe("/ur");
    expect(localePath("ur", "/?x=1")).toBe("/ur?x=1");
  });
});

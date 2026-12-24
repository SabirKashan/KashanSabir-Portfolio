export const locales = ["en", "ur"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";

/** Remembers the language that someone chose. It holds only "en" or "ur". */
export const localeCookie = "lang";

export const isLocale = (value: unknown): value is Locale => locales.includes(value as Locale);
export const directionOf = (locale: Locale) => (locale === "ur" ? "rtl" : "ltr");
export const otherLocale = (locale: Locale): Locale => (locale === "ur" ? "en" : "ur");

/** English pages have no prefix. Urdu pages live under /ur. */
export function localePath(locale: Locale, path: string): string {
  if (locale === defaultLocale) return path;
  return path === "/" ? `/${locale}` : `/${locale}${path.startsWith("/?") ? path.slice(1) : path}`;
}

/** Takes "/ur/races" apart into "ur" and "/races". */
export function splitLocale(path: string): { locale: Locale; path: string } {
  const match = /^\/ur(?=[/?#]|$)(.*)$/.exec(path);
  if (!match) return { locale: defaultLocale, path };
  return { locale: "ur", path: match[1].startsWith("/") ? match[1] : `/${match[1]}` };
}

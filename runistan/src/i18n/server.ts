import "server-only";
import { locale as rootLocale } from "next/root-params";
import { defaultLocale, isLocale, type Locale } from "./config";
import { createTranslate, type Translate } from "./translate";

/** The language of the page that is being rendered. Works in Server Components only. */
export async function getLocale(): Promise<Locale> {
  const value = await rootLocale();
  return isLocale(value) ? value : defaultLocale;
}

export async function getTranslate(): Promise<Translate> {
  return createTranslate(await getLocale());
}

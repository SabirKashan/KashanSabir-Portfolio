import type { Locale } from "./config";
import en from "./messages/en.json";
import ur from "./messages/ur.json";

type Plural = { one: string; other: string };
type Paths<T, Prefix extends string = ""> = {
  [Key in keyof T & string]: T[Key] extends string | Plural ? `${Prefix}${Key}` : Paths<T[Key], `${Prefix}${Key}.`>;
}[keyof T & string];

/** Every text in the app has a key, such as "races.title". A wrong key does not compile. */
export type MessageKey = Exclude<Paths<typeof en>, `data.${string}`>;
export type Values = Record<string, string | number>;

export interface Translate {
  (key: MessageKey, values?: Values): string;
  locale: Locale;
  /** Translates a text from the database when we know it, such as "Half marathon". */
  data: (text: string) => string;
}

const messages: Record<Locale, unknown> = { en, ur };
const known: Record<Locale, Record<string, string>> = { en: en.data, ur: ur.data };

// Keeps an English name in one piece inside an Urdu sentence.
const isolate = (text: string) => `\u2068${text}\u2069`;

export function createTranslate(locale: Locale): Translate {
  const translate = (key: MessageKey, values: Values = {}) => {
    let message: unknown = messages[locale];
    for (const part of key.split(".")) message = (message as Record<string, unknown> | undefined)?.[part];
    if (message && typeof message === "object") {
      message = (message as Plural)[values.count === 1 ? "one" : "other"];
    }
    if (typeof message !== "string") throw new Error(`There is no text for "${key}" in ${locale}`);

    return message.replace(/\{(\w+)\}/g, (_, name: string) => {
      const value = values[name];
      if (value === undefined) throw new Error(`The text "${key}" needs a value for "${name}"`);
      if (typeof value === "number") return formatNumber(value);
      return locale === "ur" && /[A-Za-z]/.test(value) ? isolate(value) : value;
    });
  };
  return Object.assign(translate, { locale, data: (text: string) => known[locale][text] ?? text });
}

/** 16000 becomes 16,000 in both languages. */
export function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(value);
}

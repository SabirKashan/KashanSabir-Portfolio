import type { Translate } from "@/i18n/translate";
import { isDay, type Day } from "./time";

/** Stops an action. The form shows the message. */
export class FormProblem extends Error {}

const slugPattern = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** The address of a page from its name: "Lahore Marathon 2027" becomes "lahore-marathon-2027". */
export const slugFrom = (name: string) =>
  name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f'’]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80)
    .replace(/-$/, "");

/** Reads the fields of a form one by one. The first field with a problem stops the action. */
export function readForm(t: Translate, data: FormData) {
  const stop = (message: string): never => {
    throw new FormProblem(message);
  };

  /** Text without spaces around it, or null when the field is empty. */
  const text = (name: string, label: string, max: number): string | null => {
    const value = data.get(name);
    const trimmed = typeof value === "string" ? value.trim().replace(/\r\n/g, "\n") : "";
    if (trimmed.length > max) stop(t("form.error.tooLong", { field: label }));
    return trimmed || null;
  };
  const needed = (name: string, label: string, max: number): string =>
    text(name, label, max) ?? stop(t("form.error.required", { field: label }));

  return {
    text,
    needed,
    ticked: (name: string) => data.get(name) === "yes",

    /** A link to another website. */
    link(name: string, label: string): string | null {
      const value = text(name, label, 500);
      if (value && !/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(value)) stop(t("form.error.url"));
      return value;
    },

    email(name: string, label: string): string | null {
      const value = text(name, label, 254)?.toLowerCase() ?? null;
      if (value && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) stop(t("form.error.email"));
      return value;
    },

    number(name: string, label: string, range: { min: number; max: number; whole?: boolean }): number | null {
      const value = text(name, label, 20)?.replaceAll(",", "");
      if (!value) return null;
      const number = Number(value);
      const isRight = Number.isFinite(number) && number >= range.min && number <= range.max && (!range.whole || Number.isInteger(number));
      return isRight ? number : stop(t("form.error.number", { field: label }));
    },

    day(name: string): Day {
      const value = text(name, "", 20) ?? "";
      return isDay(value) ? value : stop(t("form.error.date"));
    },

    /** A time on the clock, such as "17:30". */
    clock(name: string): string {
      const value = text(name, "", 20)?.slice(0, 5) ?? "";
      return /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : stop(t("form.error.time"));
    },

    /** The address of a page. An empty field takes it from the name. */
    slug(name: string, label: string, fallback: string): string {
      const value = text(name, label, 80)?.toLowerCase() ?? slugFrom(fallback);
      return slugPattern.test(value) ? value : stop(t("form.error.slug"));
    },
  };
}

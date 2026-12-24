import type { MessageKey, Translate } from "@/i18n/translate";
import type { Fee } from "./races";
import { addDays, clockOf, partsOf, weekdayOf, type Day } from "./time";

/** Turns times, dates, distances and fees into text. Every word comes from the translation files. */

export function monthName(t: Translate, month: number, short = false): string {
  return t(`date.${short ? "monthsShort" : "months"}.${month}` as MessageKey);
}

export function weekdayName(t: Translate, weekday: number): string {
  return t(`date.weekdays.${weekday}` as MessageKey);
}

/** full: Sunday 17 January 2027. medium: Sunday 17 January. plain: 17 January 2027. short: 17 January. */
export function formatDay(t: Translate, day: Day, style: "full" | "medium" | "plain" | "short" = "medium"): string {
  const { year, month, date } = partsOf(day);
  return t(`date.${style}`, { weekday: weekdayName(t, weekdayOf(day)), date, month: monthName(t, month), year: String(year) });
}

/** 17 Jan 2027, for the large date on a card. */
export function formatCardDate(t: Translate, day: Day): string {
  const { year, month, date } = partsOf(day);
  return t("date.plain", { date, month: monthName(t, month, true), year: String(year) });
}

/** "2027-01" or a full date becomes January 2027. */
export function formatMonth(t: Translate, month: string): string {
  const [year, number] = month.split("-");
  return t("date.monthYear", { month: monthName(t, Number(number)), year });
}

/** Today, Thursday 24 December. Any other day has only its date. */
export function formatDayFromNow(t: Translate, day: Day, today: Day): string {
  const date = formatDay(t, day);
  if (day === today) return t("date.withDay", { day: t("date.today"), date });
  if (day === addDays(today, 1)) return t("date.withDay", { day: t("date.tomorrow"), date });
  return date;
}

/** The date of a race. Without a confirmed date it is only the month. */
export function formatRaceDate(t: Translate, race: { race_date: Day; date_confirmed: boolean }, style: "full" | "plain" = "full"): string {
  return race.date_confirmed
    ? formatDay(t, race.race_date, style)
    : t("races.notConfirmedLong", { month: formatMonth(t, race.race_date) });
}

/** The clock in two parts, so a card can show the numbers large. 17:30 becomes "5:30" and "PM". */
export function clockParts(t: Translate, date: Date): { time: string; part: string } {
  const { hour, minute } = clockOf(date);
  const part = hour < 4 ? "lateNight" : hour < 12 ? "morning" : hour < 16 ? "midday" : hour < 20 ? "evening" : "night";
  const time = `${hour % 12 || 12}${minute === 0 ? "" : `:${String(minute).padStart(2, "0")}`}`;
  return { time, part: t(`time.part.${part}`) };
}

export function formatTime(t: Translate, date: Date, approximate = false): string {
  const text = t("time.full", clockParts(t, date));
  return approximate ? t("time.about", { time: text }) : text;
}

export function formatFee(t: Translate, fee: Fee): string {
  switch (fee.kind) {
    case "fixed":
      return t("fee.fixed", { min: fee.min });
    case "range":
      return t("fee.range", { min: fee.min, max: fee.max });
    case "from":
      return t("fee.from", { min: fee.min });
    case "unknown":
      return t("fee.unknown");
  }
}

export function formatKm(t: Translate, km: number): string {
  return t("units.km", { km });
}

/** 330 seconds becomes 5:30. */
export function formatPace(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** A pace for a text field, such as "5:30". An unknown pace is an empty field. */
export const paceInputValue = (seconds: number | null) => (seconds === null ? "" : formatPace(seconds));

/** 5:30 becomes 330 seconds. */
export function parsePace(text: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!match || Number(match[2]) > 59) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function formatPaceRange(t: Translate, from: number | null, to: number | null): string | null {
  if (from !== null && to !== null && from !== to) return t("run.paceRange", { from: formatPace(from), to: formatPace(to) });
  const one = from ?? to;
  return one === null ? null : t("run.paceOne", { from: formatPace(one) });
}


import { site } from "@/config/site";

/**
 * Times are stored in UTC and shown in Pakistan time. A "day" is a text such as "2027-01-17" and
 * always means the date in Pakistan.
 */
export type Day = string;

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** The same moment, moved so that the getUTC… methods give the clock in Pakistan. */
const shifted = (date: Date) => new Date(date.getTime() + site.utcOffsetHours * HOUR);

export function dayOf(date: Date): Day {
  return shifted(date).toISOString().slice(0, 10);
}

export function clockOf(date: Date): { hour: number; minute: number } {
  const local = shifted(date);
  return { hour: local.getUTCHours(), minute: local.getUTCMinutes() };
}

/** The value for an <input type="time">, such as "17:30". */
export function timeInputValue(date: Date): string {
  return shifted(date).toISOString().slice(11, 16);
}

export function fromPakistan(day: Day, time: string): Date {
  return new Date(`${day}T${time.slice(0, 5)}:00${site.utcOffset}`);
}

export function startOfDay(day: Day): Date {
  return fromPakistan(day, "00:00");
}

export function addDays(day: Day, days: number): Day {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
}

/** Whole days from one date to another. Tomorrow is 1. */
export function daysBetween(from: Day, to: Day): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);
}

/** 1 is Monday, 7 is Sunday. */
export function weekdayOf(day: Day): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay() || 7;
}

export function partsOf(day: Day): { year: number; month: number; date: number } {
  const [year, month, date] = day.split("-").map(Number);
  return { year, month, date };
}

/** The last day of the month that this date is in. */
export function endOfMonth(day: Day): Day {
  const { year, month } = partsOf(day);
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

/** The next moment when the clock shows a full hour. A moment that is a full hour stays the same. */
export function nextFullHour(date: Date): Date {
  return new Date(Math.ceil(date.getTime() / HOUR) * HOUR);
}

/** True for a real date in the form 2027-01-17. */
export function isDay(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && addDays(value, 0) === value;
}

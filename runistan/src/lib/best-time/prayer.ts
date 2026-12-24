import { CalculationMethod, Coordinates, Madhab, PrayerTimes } from "adhan";
import { addDays, dayOf, partsOf } from "@/lib/time";

export const prayers = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"] as const;
export type Prayer = (typeof prayers)[number];

export interface PrayerTime {
  name: Prayer;
  at: Date;
}

/** Prayer times between two moments, worked out here and not taken from a website. */
export function prayerTimes(place: { lat: number; lng: number }, from: Date, to: Date): PrayerTime[] {
  const coordinates = new Coordinates(place.lat, place.lng);
  const parameters = CalculationMethod.Karachi();
  parameters.madhab = Madhab.Hanafi;

  const times: PrayerTime[] = [];
  for (let day = dayOf(from); day <= dayOf(to); day = addDays(day, 1)) {
    // adhan reads the year, month and date of the server's clock, so build the date from the day in Pakistan.
    const { year, month, date } = partsOf(day);
    const calculated = new PrayerTimes(coordinates, new Date(year, month - 1, date), parameters);
    for (const name of prayers) times.push({ name, at: calculated[name] });
  }
  return times.filter(({ at }) => at >= from && at < to);
}

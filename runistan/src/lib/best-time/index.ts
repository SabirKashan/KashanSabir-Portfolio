import { bestTime } from "@/config/running";
import { nextFullHour } from "@/lib/time";
import type { Forecast } from "./forecast";
import { prayerTimes, type PrayerTime } from "./prayer";
import { advise, rateHour, type Advice, type RatedHour } from "./score";

export interface BestTimePlan {
  /** Up to 24 hours. Empty when there is no forecast. */
  hours: RatedHour[];
  prayers: PrayerTime[];
  advice: Advice;
  fetchedAt: Date | null;
}

const HOUR = 60 * 60 * 1000;

/** The next 24 hours for one city. Prayer times are there even when the forecast is not. */
export function planNextDay(place: { lat: number; lng: number }, forecast: Forecast | null, now: Date): BestTimePlan {
  const from = nextFullHour(now);
  const to = new Date(from.getTime() + bestTime.hours * HOUR);
  const hours = (forecast?.hours ?? []).filter(({ start }) => start >= from && start < to).map(rateHour);
  return {
    hours,
    prayers: prayerTimes(place, from, to),
    advice: advise(hours),
    fetchedAt: hours.length > 0 ? forecast!.fetchedAt : null,
  };
}

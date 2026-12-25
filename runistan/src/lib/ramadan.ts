import { ramadan } from "@/config/running";
import { prayerTimes, type Prayer } from "./best-time/prayer";
import { addDays, startOfDay, type Day } from "./time";

const MINUTE = 60 * 1000;

export type EasyRunTime = keyof typeof ramadan.runs;

export interface FastingDay {
  day: Day;
  /** The first day of the fast is 1. */
  number: number;
  sehriEnds: Date;
  iftar: Date;
  /** Three easy runs a week. The other days are for rest. */
  run: { when: EasyRunTime; from: Date; to: Date } | null;
}

/** When the fast begins and ends each day, and where an easy run fits around it. */
export function ramadanPlan(place: { lat: number; lng: number }, first: Day = ramadan.firstDay): FastingDay[] {
  return Array.from({ length: ramadan.days }, (_, i) => {
    const day = addDays(first, i);
    const times = prayerTimes(place, startOfDay(day), startOfDay(addDays(day, 1)));
    const at = (name: Prayer) => times.find((time) => time.name === name)!.at;
    const [sehriEnds, iftar] = [at("fajr"), at("maghrib")];
    const when = ramadan.week[i % 7];
    let run: FastingDay["run"] = null;
    if (when) {
      const { startsFrom, minutesAfter, lasts } = ramadan.runs[when];
      const from = new Date((startsFrom === "iftar" ? iftar : sehriEnds).getTime() + minutesAfter * MINUTE);
      run = { when, from, to: new Date(from.getTime() + lasts * MINUTE) };
    }
    return { day, number: i + 1, sehriEnds, iftar, run };
  });
}

import type { RaceDistance } from "./races";

/** The slider for a goal: from very fast to a slow walk, in steps that suit the distance. All in seconds. */
export function goalRange(km: number) {
  const step = km <= 12 ? 30 : km <= 43 ? 60 : 300;
  const at = (secondsPerKm: number) => Math.round((km * secondsPerKm) / step) * step;
  return { min: at(170), max: at(km <= 43 ? 660 : 1080), start: at(km <= 43 ? 390 : 600), step };
}

/** Whole seconds for each km. */
export const paceOf = (km: number, seconds: number) => Math.round(seconds / km);

export interface Split {
  km: number;
  seconds: number;
}

/** When a runner passes each mark at an even pace. The last one is the finish. */
export function splitsOf(km: number, seconds: number): Split[] {
  const every = km <= 12 ? 1 : km <= 43 ? 5 : 10;
  const marks: Split[] = [];
  // A mark right before the finish says nothing new.
  for (let at = every; at < km - every * 0.1; at += every) marks.push({ km: at, seconds: Math.round((seconds * at) / km) });
  return [...marks, { km, seconds }];
}

/** The distances that a runner can plan. A relay, a triathlon and a race for kids are not among them. */
export const planDistances = <T extends Pick<RaceDistance, "km" | "is_kids">>(distances: T[]) =>
  distances.filter((distance): distance is T & { km: number } => distance.km !== null && distance.km >= 1 && !distance.is_kids);

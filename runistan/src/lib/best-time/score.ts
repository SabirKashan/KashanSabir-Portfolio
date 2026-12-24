import { bestTime } from "@/config/running";
import { aqiFromPm25 } from "./aqi";

/** One hour of the forecast. A value is null when Open-Meteo has none for this hour. */
export interface ForecastHour {
  start: Date;
  feelsLike: number | null;
  /** The chance of rain between the start and the end of this hour, in percent. */
  rainChance: number | null;
  isDay: boolean;
  pm25: number | null;
}

export type Limit = "air" | "heat";

export interface RatedHour extends ForecastHour {
  aqi: number | null;
  /** The apparent temperature in whole degrees, so 28.5 counts as 28 and 37.9 is not 38 yet. */
  degrees: number | null;
  rainLikely: boolean;
  limits: Limit[];
  /** Null when a hard limit is broken, or when the air or heat of this hour is not known. */
  score: number | null;
  needsCare: boolean;
}

/** Why the suggested hour won. Each one is a fact about the hours that were compared. */
export type Reason = "cleanest" | "coolest" | "best_mix";

export type Advice =
  | { kind: "run"; hour: RatedHour; reason: Reason }
  | { kind: "stay_in" }
  | { kind: "unknown" };

export function rateHour(hour: ForecastHour): RatedHour {
  const aqi = hour.pm25 === null ? null : aqiFromPm25(hour.pm25);
  const degrees = hour.feelsLike === null ? null : Math.floor(hour.feelsLike);
  const rainLikely = hour.rainChance !== null && hour.rainChance > bestTime.rainAbove;

  // Hard limits come before the score.
  const limits: Limit[] = [];
  if (aqi !== null && aqi > bestTime.airLimitAqi) limits.push("air");
  if (degrees !== null && degrees >= bestTime.heatLimit) limits.push("heat");

  let score: number | null = null;
  if (limits.length === 0 && aqi !== null && degrees !== null) {
    const air = bestTime.airPoints.find(({ aqiFrom, aqiTo }) => aqi >= aqiFrom && aqi <= aqiTo);
    const heat = bestTime.feelsLikePoints.find(({ from, to }) => degrees >= from && degrees <= to);
    score =
      bestTime.startScore -
      (air?.points ?? 0) -
      (heat?.points ?? 0) -
      (rainLikely ? bestTime.rainPoints : 0) -
      (hour.isDay ? 0 : bestTime.darkPoints);
  }

  return {
    ...hour,
    aqi,
    degrees,
    rainLikely,
    limits,
    score,
    needsCare: limits.length === 0 && aqi !== null && aqi >= bestTime.careFromAqi,
  };
}

/** The hour with the best score. On a tie the cleaner hour wins, and after that the earlier one. */
export function advise(hours: RatedHour[]): Advice {
  let best: RatedHour | null = null;
  for (const hour of hours) {
    if (hour.score === null) continue;
    if (
      !best ||
      hour.score > best.score! ||
      (hour.score === best.score && hour.pm25! < best.pm25!)
    ) {
      best = hour;
    }
  }

  if (best) return { kind: "run", hour: best, reason: reasonFor(best, hours) };
  // Only say "stay in" when we know every hour is bad. A gap in the data is not a reason.
  const allBad = hours.length > 0 && hours.every((hour) => hour.limits.length > 0);
  return { kind: allBad ? "stay_in" : "unknown" };
}

function reasonFor(best: RatedHour, hours: RatedHour[]): Reason {
  const others = hours.filter((hour) => hour !== best);
  if (others.every((hour) => hour.pm25 === null || best.pm25! <= hour.pm25)) return "cleanest";

  // "Coolest" only helps on a warm day. In winter it would be a strange reason to pick an hour.
  const warmDay = hours.some((hour) => hour.degrees !== null && hour.degrees >= bestTime.warmFrom);
  if (warmDay && others.every((hour) => hour.degrees === null || best.degrees! <= hour.degrees)) return "coolest";

  return "best_mix";
}

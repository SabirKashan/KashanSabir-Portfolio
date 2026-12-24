import { bestTimeGroups } from "@/config/running";
import { groupOf } from "@/lib/distances";

export type BestTimeGroup = (typeof bestTimeGroups)[number];

interface Timed {
  chip_seconds: number | null;
  gun_seconds: number | null;
}

/** Rule: use the chip time, or the gun time when the chip time is missing. */
export function officialSeconds(result: Timed): number | null {
  return result.chip_seconds ?? result.gun_seconds;
}

/** The fastest result for 5K, 10K, half and full. Give it approved results only. */
export function bestTimes<T extends Timed & { distance_km: number | null }>(results: T[]): Record<BestTimeGroup, T | null> {
  const best = Object.fromEntries(bestTimeGroups.map((group) => [group, null])) as Record<BestTimeGroup, T | null>;
  for (const result of results) {
    const group = groupOf({ km: result.distance_km }) as BestTimeGroup;
    const seconds = officialSeconds(result);
    if (!bestTimeGroups.includes(group) || seconds === null) continue;
    const current = best[group];
    if (!current || seconds < officialSeconds(current)!) best[group] = result;
  }
  return best;
}

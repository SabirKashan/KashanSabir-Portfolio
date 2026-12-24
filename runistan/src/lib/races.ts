import { distanceFilter, groupOf, type DistanceGroup } from "./distances";
import { daysBetween, endOfMonth, type Day } from "./time";

export interface RaceDistance {
  id: string;
  label: string;
  km: number | null;
  fee_min_pkr: number | null;
  fee_max_pkr: number | null;
  note: string | null;
  is_kids: boolean;
}

interface Dated {
  race_date: Day;
  date_confirmed: boolean;
}

/** A race without a confirmed date is only over when its whole month is over. */
export function isPast(race: Dated, today: Day): boolean {
  return (race.date_confirmed ? race.race_date : endOfMonth(race.race_date)) < today;
}

/** Whole days to go, or null when the date is not confirmed or the race is over. */
export function daysToGo(race: Dated, today: Day): number | null {
  if (!race.date_confirmed || isPast(race, today)) return null;
  return daysBetween(today, race.race_date);
}

/** The next race with a confirmed date, because only that one can have a countdown. */
export function nextRace<T extends Dated>(races: T[], today: Day): T | null {
  return (
    races
      .filter((race) => race.date_confirmed && !isPast(race, today))
      .sort((a, b) => a.race_date.localeCompare(b.race_date))[0] ?? null
  );
}

export type Fee =
  | { kind: "fixed"; min: number }
  | { kind: "range"; min: number; max: number }
  | { kind: "from"; min: number }
  | { kind: "unknown" };

export function feeOf({ fee_min_pkr: min, fee_max_pkr: max }: Pick<RaceDistance, "fee_min_pkr" | "fee_max_pkr">): Fee {
  if (min === null) return { kind: "unknown" };
  if (max === null) return { kind: "from", min };
  return min === max ? { kind: "fixed", min } : { kind: "range", min, max };
}

/** The lowest fee of a race for one line on a card. A kids' race is cheaper, so it does not count. */
export function lowestFee(distances: RaceDistance[]): Fee {
  const fees = distances.filter((distance) => !distance.is_kids && distance.fee_min_pkr !== null);
  if (fees.length === 0) return { kind: "unknown" };
  const min = Math.min(...fees.map((distance) => distance.fee_min_pkr!));
  const same = fees.every((distance) => distance.fee_min_pkr === min && distance.fee_max_pkr === min);
  return same && fees.length === distances.filter((distance) => !distance.is_kids).length
    ? { kind: "fixed", min }
    : { kind: "from", min };
}

export interface RaceFilters {
  city: string | null;
  distance: DistanceGroup | null;
  /** Such as "2027-01". */
  month: string | null;
  /** The most a runner wants to pay, in PKR. */
  price: number | null;
}

interface Race extends Dated {
  city_slug: string;
  distances: RaceDistance[];
}

export function filterRaces<T extends Race>(races: T[], filters: RaceFilters): T[] {
  return races.filter((race) => {
    if (filters.city && race.city_slug !== filters.city) return false;
    if (filters.month && race.race_date.slice(0, 7) !== filters.month) return false;
    if (!filters.distance && filters.price === null) return true;

    // The price has to fit the distance that the runner chose. A cheap kids' race only counts when the
    // runner is looking for one, and a fee that is not announced never counts as cheap.
    return race.distances.some((distance) => {
      const group = groupOf(distance);
      if (filters.distance ? group !== filters.distance : group === "kids") return false;
      return filters.price === null || (distance.fee_min_pkr !== null && distance.fee_min_pkr <= filters.price);
    });
  });
}

/** Upcoming races first to last, past races last to first. */
export function splitRaces<T extends Dated>(races: T[], today: Day): { upcoming: T[]; past: T[] } {
  const byDate = [...races].sort((a, b) => a.race_date.localeCompare(b.race_date));
  return {
    upcoming: byDate.filter((race) => !isPast(race, today)),
    past: byDate.filter((race) => isPast(race, today)).reverse(),
  };
}

/** The months that have a race, for the month filter. */
export function monthsOf(races: Dated[]): string[] {
  return [...new Set(races.map((race) => race.race_date.slice(0, 7)))].sort();
}

/** The distance groups of these races, in the order of the filter. */
export function groupsOf(distances: { km: number | null; is_kids: boolean }[]): DistanceGroup[] {
  const groups = new Set(distances.map(groupOf));
  return distanceFilter.filter((group) => groups.has(group));
}

/** Kids first, then short to long, then a relay or a triathlon that has no single distance. */
export function sortDistances<T extends { km: number | null; is_kids: boolean; label: string }>(distances: T[]): T[] {
  const order = (distance: T) => (distance.is_kids ? -1 : (distance.km ?? Infinity));
  return [...distances].sort((a, b) => order(a) - order(b) || a.label.localeCompare(b.label));
}

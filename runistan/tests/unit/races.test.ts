import { describe, expect, it } from "vitest";
import { groupOf } from "@/lib/distances";
import { daysToGo, feeOf, filterRaces, isPast, lowestFee, monthsOf, nextRace, sortDistances, splitRaces, type RaceDistance } from "@/lib/races";

const distance = (label: string, km: number | null, min: number | null, max: number | null = min, is_kids = false): RaceDistance => ({
  id: label, label, km, fee_min_pkr: min, fee_max_pkr: max, note: null, is_kids,
});
const none = { city: null, distance: null, month: null, price: null };

const festival = {
  slug: "festival", race_date: "2027-02-07", date_confirmed: true, city_slug: "islamabad",
  distances: [distance("Kids race", null, 2000, 2000, true), distance("5K", 5, 3000, 4000), distance("21K", 21, 3000, 4000), distance("42K", 42, 3000, 4000)],
};
const karachi = {
  slug: "karachi", race_date: "2027-01-03", date_confirmed: true, city_slug: "karachi",
  distances: [distance("5K", 5, 4000), distance("Full marathon", 42.195, 7000), distance("Relay, team of 4", null, 16000)],
};
const galiyat = {
  slug: "galiyat", race_date: "2027-07-01", date_confirmed: false, city_slug: "nathia-gali",
  distances: [distance("20K", 20, null), distance("100K", 100, null)],
};
const races = [galiyat, festival, karachi];
const slugs = (list: { slug: string }[]) => list.map((race) => race.slug);

describe("race dates", () => {
  it("keeps a race under upcoming on race day and moves it to past the day after", () => {
    expect(isPast(karachi, "2027-01-03")).toBe(false);
    expect(isPast(karachi, "2027-01-04")).toBe(true);
    expect(slugs(splitRaces(races, "2027-02-08").past)).toEqual(["festival", "karachi"]);
    expect(slugs(splitRaces(races, "2026-12-24").upcoming)).toEqual(["karachi", "festival", "galiyat"]);
  });

  it("treats a date that is not confirmed as the whole month", () => {
    expect(isPast(galiyat, "2027-07-31")).toBe(false);
    expect(isPast(galiyat, "2027-08-01")).toBe(true);
    expect(daysToGo(galiyat, "2027-06-01")).toBeNull();
  });

  it("counts whole days to the next race with a confirmed date", () => {
    expect(nextRace(races, "2026-12-24")?.slug).toBe("karachi");
    expect(daysToGo(karachi, "2026-12-24")).toBe(10);
    expect(daysToGo(karachi, "2027-01-03")).toBe(0);
    expect(daysToGo(karachi, "2027-01-04")).toBeNull();
    expect(nextRace(races, "2027-06-01")).toBeNull();
  });
});

describe("race filters", () => {
  it("filters by city, month and distance", () => {
    expect(slugs(filterRaces(races, { ...none, city: "islamabad" }))).toEqual(["festival"]);
    expect(slugs(filterRaces(races, { ...none, month: "2027-07" }))).toEqual(["galiyat"]);
    expect(slugs(filterRaces(races, { ...none, distance: "full" }))).toEqual(["festival", "karachi"]);
    expect(slugs(filterRaces(races, { ...none, distance: "longer" }))).toEqual(["galiyat"]);
    expect(slugs(filterRaces(races, { ...none, distance: "kids" }))).toEqual(["festival"]);
    expect(monthsOf(races)).toEqual(["2027-01", "2027-02", "2027-07"]);
  });

  it("compares the price with the chosen distance", () => {
    expect(slugs(filterRaces(races, { ...none, price: 4000 }))).toEqual(["festival", "karachi"]);
    // Karachi has a 5K for 4000, but its full marathon costs 7000.
    expect(slugs(filterRaces(races, { ...none, price: 4000, distance: "full" }))).toEqual(["festival"]);
  });

  it("does not count a kids' race or a fee that is not announced as cheap", () => {
    expect(slugs(filterRaces(races, { ...none, price: 2500 }))).toEqual([]);
    expect(slugs(filterRaces(races, { ...none, price: 2500, distance: "kids" }))).toEqual(["festival"]);
    expect(slugs(filterRaces(races, { ...none, price: 7500, city: "nathia-gali" }))).toEqual([]);
  });
});

describe("fees and distances", () => {
  it("reads a fixed fee, a range, a lowest fee and no fee", () => {
    expect(feeOf(distance("a", 5, 4000))).toEqual({ kind: "fixed", min: 4000 });
    expect(feeOf(distance("a", 5, 3000, 4000))).toEqual({ kind: "range", min: 3000, max: 4000 });
    expect(feeOf(distance("a", 5, 2500, null))).toEqual({ kind: "from", min: 2500 });
    expect(feeOf(distance("a", 5, null))).toEqual({ kind: "unknown" });
  });

  it("gives the lowest fee of a race without the kids' race", () => {
    expect(lowestFee(festival.distances)).toEqual({ kind: "from", min: 3000 });
    expect(lowestFee(karachi.distances)).toEqual({ kind: "from", min: 4000 });
    expect(lowestFee([distance("5K", 5, 4000), distance("10K", 10, 4000)])).toEqual({ kind: "fixed", min: 4000 });
    expect(lowestFee(galiyat.distances)).toEqual({ kind: "unknown" });
  });

  it("puts 21K with the half and 42K with the full marathon", () => {
    const groups = [5, 10, 14, 20, 21, 21.0975, 30, 42, 42.195, 50].map((km) => groupOf({ km }));
    expect(groups).toEqual(["5k", "10k", "other", "other", "half", "half", "other", "full", "full", "longer"]);
    expect(groupOf({ km: null })).toBe("other");
    expect(groupOf({ km: null, is_kids: true })).toBe("kids");
  });

  it("lists distances from short to long", () => {
    expect(sortDistances([...karachi.distances, ...festival.distances.slice(0, 1)]).map((one) => one.label)).toEqual([
      "Kids race", "5K", "Full marathon", "Relay, team of 4",
    ]);
  });
});

import { describe, expect, it } from "vitest";
import { isFreshDatabase, sql, withDatabase } from "./harness";

withDatabase();

// These compare the seed with the brief, so they need a database that holds only the seed.
describe.runIf(isFreshDatabase)("seed data", () => {
  it("has 5 cities on the board, 5 clubs, 9 races and 9 weekly runs, and nothing else", async () => {
    const count = async (table: string) => (await sql(`select 1 from public.${table}`)).length;
    expect({
      cities: (await sql("select 1 from public.cities where featured")).length,
      clubs: await count("clubs"),
      races: await count("races"),
      weekly_runs: await count("weekly_runs"),
      profiles: await count("profiles"),
      results: await count("results"),
      race_reviews: await count("race_reviews"),
      rsvps: await count("rsvps"),
    }).toEqual({ cities: 5, clubs: 5, races: 9, weekly_runs: 9, profiles: 0, results: 0, race_reviews: 0, rsvps: 0 });
  });

  it("marks no club as verified", async () => {
    expect(await sql("select name from public.clubs where verified")).toEqual([]);
  });

  it("has the race dates from the brief, and says that Galiyat is not confirmed", async () => {
    const races = await sql<{ name: string; day: string; date_confirmed: boolean }>(
      "select name, to_char(race_date, 'YYYY-MM-DD') as day, date_confirmed from public.races order by race_date",
    );
    expect(races.map((race) => [race.day, race.name, race.date_confirmed])).toEqual([
      ["2027-01-03", "BYD Karachi Marathon 2027", true],
      ["2027-01-17", "Islamabad Marathon 2027", true],
      ["2027-01-31", "Lahore Marathon 2027", true],
      ["2027-02-07", "Margalla Trail Running Festival 2027", true],
      ["2027-03-28", "Margalla Hills Marathon 2027", true],
      ["2027-04-04", "Margalla Marathon 2027", true],
      ["2027-04-18", "Margalla Triathlon and 5K 2027", true],
      ["2027-07-01", "Galiyat Mountain Trail 2027", false],
      ["2027-12-04", "Margalla Backyard Ultra 2027", true],
    ]);
  });

  it("does not invent a level or a pace", async () => {
    expect(await sql("select title from public.weekly_runs where level is not null or pace_min is not null or pace_max is not null")).toEqual([]);
    expect(await sql("select title, distance_km::float as km from public.weekly_runs where distance_km is not null")).toEqual([
      { title: "Trail 3 and 5 Run", km: 8 },
    ]);
  });
});

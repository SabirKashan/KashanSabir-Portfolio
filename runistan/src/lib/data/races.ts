import "server-only";
import { cache } from "react";
import { sortDistances, type RaceDistance } from "@/lib/races";
import { getDb } from "@/lib/supabase/server";
import type { City } from "./places";
import { firstRow, rows } from "./query";

export interface Race {
  id: string;
  slug: string;
  name: string;
  organiser: string;
  race_date: string;
  date_confirmed: boolean;
  venue: string | null;
  signup_url: string | null;
  source_url: string | null;
  last_checked_at: string;
  city: City;
  city_slug: string;
  distances: RaceDistance[];
}

const columns = `
  id, slug, name, organiser, race_date, date_confirmed, venue, signup_url, source_url, last_checked_at,
  city:cities (id, slug, name, name_ur, lat, lng, featured),
  distances:race_distances (id, label, km, fee_min_pkr, fee_max_pkr, note, is_kids)
` as const;

const complete = <T extends { city: City; distances: RaceDistance[] }>(race: T) => ({
  ...race,
  city_slug: race.city.slug,
  distances: sortDistances(race.distances),
});

export const listRaces = cache(async (): Promise<Race[]> => {
  const db = await getDb();
  return (await rows(db.from("races").select(columns).order("race_date").order("name"))).map(complete);
});

export const getRace = cache(async (slug: string): Promise<Race | null> => {
  const db = await getDb();
  const race = await firstRow(db.from("races").select(columns).eq("slug", slug));
  return race && complete(race);
});

/** How many finishers each distance has. A race without results is not in the list. */
export const listLoadedResults = cache(async () => {
  const db = await getDb();
  return rows<{ race_id: string; race_distance_id: string; finishers: number }>(db.rpc("list_loaded_results"));
});

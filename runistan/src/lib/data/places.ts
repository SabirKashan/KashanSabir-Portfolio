import "server-only";
import { cache } from "react";
import type { Locale } from "@/i18n/config";
import { getDb } from "@/lib/supabase/server";
import { firstRow, rows } from "./query";
import { shared } from "./shared";

export interface City {
  id: string;
  slug: string;
  name: string;
  name_ur: string;
  lat: number;
  lng: number;
  /** On the board on Home. Every other town is found by its name. */
  featured: boolean;
}

export interface Club {
  id: string;
  slug: string;
  name: string;
  city_id: string;
  /** A village that is not on the list. The city is then the nearest town. */
  village: string | null;
  about: string | null;
  website: string | null;
  instagram: string | null;
  strava_club: string | null;
  verified: boolean;
  women_only: boolean;
  /** Only the leaders and the admin ever see a club that is not approved. */
  status: string;
}

export const listCities = shared("cities", (db): Promise<City[]> =>
  rows(db.from("cities").select("id, slug, name, name_ur, lat, lng, featured").order("name")),
);

export const listClubs = shared("clubs", (db): Promise<Club[]> =>
  rows(db.from("clubs").select("*").eq("status", "approved").order("name")),
);

export const getClub = cache(async (slug: string): Promise<Club | null> => {
  const approved = (await listClubs()).find((club) => club.slug === slug);
  if (approved) return approved;
  // Its leaders and the admin also see a club that waits.
  const db = await getDb();
  return firstRow(db.from("clubs").select("*").eq("slug", slug));
});

export const cityName = (locale: Locale, city: Pick<City, "name" | "name_ur">) =>
  locale === "ur" ? city.name_ur : city.name;

/** "Mankiala, Gujar Khan": the village first, then the town next to it. */
export const placeName = (locale: Locale, city: Pick<City, "name" | "name_ur">, village: string | null) =>
  [village, cityName(locale, city)].filter((name) => name !== null).join(locale === "ur" ? "، " : ", ");

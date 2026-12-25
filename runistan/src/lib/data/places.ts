import "server-only";
import { cache } from "react";
import type { Locale } from "@/i18n/config";
import { getDb } from "@/lib/supabase/server";
import { firstRow, rows } from "./query";

export interface City {
  id: string;
  slug: string;
  name: string;
  name_ur: string;
  lat: number;
  lng: number;
}

export interface Club {
  id: string;
  slug: string;
  name: string;
  city_id: string;
  about: string | null;
  website: string | null;
  instagram: string | null;
  strava_club: string | null;
  verified: boolean;
  women_only: boolean;
  /** Only the leaders and the admin ever see a club that is not approved. */
  status: string;
}

export const listCities = cache(async (): Promise<City[]> => {
  const db = await getDb();
  return rows(db.from("cities").select("id, slug, name, name_ur, lat, lng").order("name"));
});

export const listClubs = cache(async (): Promise<Club[]> => {
  const db = await getDb();
  return rows(db.from("clubs").select("*").eq("status", "approved").order("name"));
});

export const getClub = cache(async (slug: string): Promise<Club | null> => {
  const db = await getDb();
  return firstRow(db.from("clubs").select("*").eq("slug", slug));
});

export const cityName = (locale: Locale, city: Pick<City, "name" | "name_ur">) =>
  locale === "ur" ? city.name_ur : city.name;

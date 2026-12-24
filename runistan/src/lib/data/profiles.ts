import "server-only";
import { cache } from "react";
import { getDb } from "@/lib/supabase/server";
import { firstRow, rows } from "./query";
import type { Result } from "./results";

export interface Profile {
  handle: string;
  display_name: string | null;
  city_slug: string | null;
  club_slug: string | null;
  club_name: string | null;
  is_public: boolean;
  is_me: boolean;
}

/** Null for a private page, unless it is your own. A private page and an unknown one look the same. */
export const getProfile = cache(async (handle: string): Promise<Profile | null> => {
  const db = await getDb();
  return firstRow(db.rpc("get_profile", { p_handle: handle }) as unknown as PromiseLike<{ data: Profile[] | null; error: null }>);
});

/** Approved results only, the newest race first. */
export const listProfileResults = cache(async (handle: string): Promise<Result[]> => {
  const db = await getDb();
  return rows(
    db.rpc("list_profile_results", { p_handle: handle }) as unknown as PromiseLike<{ data: Result[] | null; error: null }>,
  );
});

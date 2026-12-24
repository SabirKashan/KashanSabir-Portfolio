import "server-only";
import { cache } from "react";
import { pages } from "@/config/running";
import { getDb } from "@/lib/supabase/server";
import { firstRow, isId, rows } from "./query";

export interface Result {
  id: string;
  bib: string;
  name: string;
  gender: "M" | "F" | null;
  chip_seconds: number | null;
  gun_seconds: number | null;
  overall_rank: number | null;
  gender_rank: number | null;
  distance_label: string;
  distance_km: number | null;
  race_slug: string;
  race_name: string;
  race_date: string;
  /** Pending or approved. Empty when nobody has claimed this result. */
  claim_status: "pending" | "approved" | null;
  /** The runner's page, only when it is public. */
  runner_handle: string | null;
}

type Cards = PromiseLike<{ data: Result[] | null; error: null }>;

/** One page of a list. It asks for one row more, to know if there is a next page. */
export interface Paged {
  results: Result[];
  hasNext: boolean;
}

const page = (list: Result[], size: number): Paged => ({ results: list.slice(0, size), hasNext: list.length > size });

export async function searchResults(query: string, pageNumber: number): Promise<Paged> {
  const db = await getDb();
  const size = pages.search;
  const request = db.rpc("search_results", { p_query: query, p_limit: size + 1, p_offset: (pageNumber - 1) * size });
  return page(await rows(request as unknown as Cards), size);
}

export async function listRaceResults(raceId: string, distanceId: string, pageNumber: number): Promise<Paged> {
  const db = await getDb();
  const size = pages.results;
  const request = db.rpc("list_race_results", {
    p_race_id: raceId,
    p_distance_id: distanceId,
    p_limit: size + 1,
    p_offset: (pageNumber - 1) * size,
  });
  return page(await rows(request as unknown as Cards), size);
}

/** Null for a hidden result, also through its old link. */
export const getResult = cache(async (id: string): Promise<Result | null> => {
  if (!isId(id)) return null;
  const db = await getDb();
  return firstRow(db.rpc("get_result", { p_id: id }) as unknown as Cards);
});

/** What this visitor asked for: their own claim on a result. */
export async function getMyClaim(resultId: string, userId: string) {
  const db = await getDb();
  return firstRow(db.from("result_claims").select("id, status").eq("result_id", resultId).eq("user_id", userId));
}

/** The results that this visitor asked for and the admin still has to check. */
export async function listMyWaitingResults(userId: string): Promise<Result[]> {
  const db = await getDb();
  const claims = await rows(
    db.from("result_claims").select("result_id").eq("user_id", userId).eq("status", "pending").order("created_at"),
  );
  const results = await Promise.all(claims.map(({ result_id }) => getResult(result_id)));
  return results.filter((result) => result !== null);
}

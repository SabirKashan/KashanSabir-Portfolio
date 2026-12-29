import "server-only";
import { getDb } from "@/lib/supabase/server";
import { firstRow, rows } from "./query";

// Everything here is for the admin pages. Row level security gives these rows to an admin only.

const DECIDED_SHOWN = 20;

const resultColumns = `
  id, name, bib, chip_seconds, gun_seconds, overall_rank, hidden,
  race:races (name, slug, race_date), distance:race_distances (label)
` as const;
const personColumns = `handle, display_name, is_public` as const;

type Queue = "result_claims" | "race_reviews" | "club_claims" | "hide_requests" | "clubs" | "challenge_runs" | "teams" | "race_suggestions";

/** Clubs that people registered: the ones that wait, and the ones that were rejected. */
export async function listClubRequests() {
  const db = await getDb();
  const columns = `
    id, slug, name, about, website, instagram, strava_club, status, created_at,
    village, city:cities (name, name_ur),
    leaders:club_leaders (person:profiles (${personColumns}))
  ` as const;
  const [waiting, decided] = await Promise.all([
    rows(db.from("clubs").select(columns).eq("status", "pending").order("created_at")),
    rows(db.from("clubs").select(columns).eq("status", "rejected").order("created_at", { ascending: false }).limit(DECIDED_SHOWN)),
  ]);
  return { waiting, decided };
}

/** How many things wait for a decision. */
export async function countWaiting(table: Queue): Promise<number> {
  const db = await getDb();
  const { count, error } = await db.from(table).select("id", { count: "exact", head: true }).eq("status", "pending");
  if (error) throw new Error(`The database could not count ${table}.`);
  return count ?? 0;
}

export async function listClaims() {
  const db = await getDb();
  const columns = `id, status, created_at, person:profiles (${personColumns}), result:results (${resultColumns})` as const;
  const [waiting, decided] = await Promise.all([
    rows(db.from("result_claims").select(columns).eq("status", "pending").order("created_at")),
    rows(db.from("result_claims").select(columns).neq("status", "pending").order("created_at", { ascending: false }).limit(DECIDED_SHOWN)),
  ]);
  return { waiting, decided };
}

export async function listReviewsToDecide() {
  const db = await getDb();
  const columns = `
    id, status, created_at, course, water, timing, medal, value, body,
    person:profiles (${personColumns}), race:races (name, slug)
  ` as const;
  const [waiting, decided] = await Promise.all([
    rows(db.from("race_reviews").select(columns).eq("status", "pending").order("created_at")),
    rows(db.from("race_reviews").select(columns).neq("status", "pending").order("created_at", { ascending: false }).limit(DECIDED_SHOWN)),
  ]);
  return { waiting, decided };
}

export async function listClubClaims() {
  const db = await getDb();
  const columns = `id, status, created_at, message, person:profiles (${personColumns}), club:clubs (name, slug)` as const;
  const [waiting, decided] = await Promise.all([
    rows(db.from("club_claims").select(columns).eq("status", "pending").order("created_at")),
    rows(db.from("club_claims").select(columns).neq("status", "pending").order("created_at", { ascending: false }).limit(DECIDED_SHOWN)),
  ]);
  return { waiting, decided };
}

export async function listHideRequests() {
  const db = await getDb();
  const columns = `id, status, created_at, reason, contact_email, result:results (${resultColumns})` as const;
  const [waiting, decided] = await Promise.all([
    rows(db.from("hide_requests").select(columns).eq("status", "pending").order("created_at")),
    rows(db.from("hide_requests").select(columns).neq("status", "pending").order("created_at", { ascending: false }).limit(DECIDED_SHOWN)),
  ]);
  return { waiting, decided };
}

export type AdminResult = Awaited<ReturnType<typeof findResults>>[number];

/** Looks in visible and hidden results, by a part of the name or by the whole bib. */
export async function findResults(query: string) {
  const db = await getDb();
  const part = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
  const [byBib, byName] = await Promise.all([
    rows(db.from("results").select(resultColumns).eq("bib", query).limit(50)),
    rows(db.from("results").select(resultColumns).ilike("name", part).order("name").limit(50)),
  ]);
  return [...new Map([...byBib, ...byName].map((result) => [result.id, result])).values()];
}

export async function listHiddenResults() {
  const db = await getDb();
  return rows(db.from("results").select(resultColumns).eq("hidden", true).order("name").limit(200));
}

export async function listWeeklyRuns() {
  const db = await getDb();
  return rows(
    db
      .from("weekly_runs")
      .select("id, title, weekday, start_time, time_is_approximate, active, women_only, club:clubs (name)")
      .order("weekday")
      .order("start_time"),
  );
}

export async function getWeeklyRun(id: string) {
  const db = await getDb();
  return firstRow(db.from("weekly_runs").select("*").eq("id", id));
}

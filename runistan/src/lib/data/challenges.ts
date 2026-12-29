import "server-only";
import { cache } from "react";
import { getUser } from "@/lib/auth";
import type { Day } from "@/lib/time";
import { getDb } from "@/lib/supabase/server";
import { firstRow, isId, rows } from "./query";
import { shared } from "./shared";

export const goalTypes = ["total_km", "active_days", "longest_run"] as const;
export type GoalType = (typeof goalTypes)[number];

export interface Challenge {
  id: string;
  slug: string;
  name: string;
  brand: string;
  colour: string;
  city_id: string | null;
  starts_on: Day;
  ends_on: Day;
  goal_type: GoalType;
  goal_value: number;
  rules: string | null;
  prizes: string | null;
  prize_count: number;
  published: boolean;
  seed_hash: string | null;
  seed: string | null;
  drawn_at: string | null;
}

type Rows = PromiseLike<{ data: Challenge[] | null; error: null }>;

/** The challenges on the site. */
export const listChallenges = shared("challenges", (db): Promise<Challenge[]> =>
  rows(db.from("challenges").select("*").eq("published", true).order("ends_on", { ascending: false }) as unknown as Rows),
);

/** For the admin: also the drafts. */
export async function listChallengesAndDrafts(): Promise<Challenge[]> {
  const db = await getDb();
  return rows(db.from("challenges").select("*").order("ends_on", { ascending: false }) as unknown as Rows);
}

export const getChallenge = cache(async (slug: string): Promise<Challenge | null> => {
  const db = await getDb();
  return firstRow(db.from("challenges").select("*").eq("slug", slug) as unknown as Rows);
});

export const phaseOf = (challenge: Pick<Challenge, "starts_on" | "ends_on">, today: Day) =>
  today < challenge.starts_on ? "coming" : today > challenge.ends_on ? "over" : "on";

/** The challenges that this person has joined, the newest first. */
export async function listMyChallenges(userId: string): Promise<Challenge[]> {
  const db = await getDb();
  const found = await rows(db.from("challenge_members").select("challenge:challenges!inner (*)").eq("user_id", userId));
  return found.map(({ challenge }) => challenge as Challenge).sort((a, b) => b.ends_on.localeCompare(a.ends_on));
}

export async function countJoined(challengeId: string): Promise<number> {
  const db = await getDb();
  const { data } = await db.rpc("count_challenge_members", { p_challenge_id: challengeId });
  return data ?? 0;
}

export async function listLeaderboard(challengeId: string) {
  const db = await getDb();
  return rows(db.rpc("list_leaderboard", { p_challenge_id: challengeId }));
}

/** Your own score and ticket. Empty for someone who has not joined. */
export const getMyScore = cache(async (challengeId: string) => {
  const db = await getDb();
  return firstRow(db.rpc("get_my_challenge_score", { p_challenge_id: challengeId }));
});

export async function listMyRuns(challengeId: string, userId: string) {
  const db = await getDb();
  return rows(
    db
      .from("challenge_runs")
      .select("id, run_day, km, seconds, status")
      .eq("challenge_id", challengeId)
      .eq("user_id", userId)
      .order("run_day", { ascending: false })
      .order("created_at", { ascending: false }),
  );
}

/** What anyone needs to work the lucky draw out again. */
export async function getDraw(challengeId: string) {
  const db = await getDb();
  const [winners, tickets] = await Promise.all([
    rows(db.from("challenge_winners").select("place, ticket").eq("challenge_id", challengeId).order("place")),
    rows(db.from("challenge_tickets").select("ticket").eq("challenge_id", challengeId).order("ticket")),
  ]);
  return { winners, tickets: tickets.map(({ ticket }) => ticket) };
}

export async function getReport(token: string) {
  if (!isId(token)) return null;
  const db = await getDb();
  return firstRow(db.rpc("get_challenge_report", { p_token: token }));
}

/** Postgres sends a file as "\x89504e…". */
const bytes = (hex: string) => new Uint8Array(Buffer.from(hex.slice(2), "hex"));

export async function getLogo(challengeId: string): Promise<Uint8Array<ArrayBuffer> | null> {
  const db = await getDb();
  const row = await firstRow(db.from("challenge_logos").select("image").eq("challenge_id", challengeId));
  return row && bytes(row.image);
}

/** Only the runner and the admin get an answer here. */
export async function getScreenshot(runId: string): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!isId(runId) || !(await getUser())) return null;
  const db = await getDb();
  const row = await firstRow(db.from("challenge_screenshots").select("image").eq("run_id", runId));
  return row && bytes(row.image);
}

/** For the admin: the runs that wait, and the last ones that were decided. */
export async function listRunsToDecide() {
  const db = await getDb();
  const columns = `
    id, run_day, km, seconds, status, reasons, created_at,
    screenshot:challenge_screenshots (run_id),
    member:challenge_members (
      person:profiles (handle, display_name, is_public),
      challenge:challenges (name, slug, drawn_at)
    )
  ` as const;
  const [waiting, decided] = await Promise.all([
    rows(db.from("challenge_runs").select(columns).eq("status", "pending").order("created_at").limit(50)),
    rows(db.from("challenge_runs").select(columns).neq("status", "pending").order("created_at", { ascending: false }).limit(20)),
  ]);
  return { waiting, decided };
}

export async function getReportToken(challengeId: string): Promise<string | null> {
  const db = await getDb();
  const row = await firstRow(db.from("challenge_reports").select("token").eq("challenge_id", challengeId));
  return row?.token ?? null;
}

import "server-only";
import { cache } from "react";
import { getDb } from "@/lib/supabase/server";
import { firstRow, isId, rows } from "./query";

export type RunType = "road" | "trail" | "track" | "hike" | "mixed";
export type Level = "all" | "beginner" | "intermediate" | "advanced";
export const levels: Level[] = ["all", "beginner", "intermediate", "advanced"];
export const runTypes: RunType[] = ["road", "trail", "track", "hike", "mixed"];

/** One date of a weekly run, as this visitor may see it. */
export interface Run {
  id: string;
  weekly_run_id: string;
  title: string;
  club_slug: string;
  club_name: string;
  city_slug: string;
  /** The usual day: 1 is Monday, 7 is Sunday. */
  weekday: number;
  starts_at: string;
  time_is_approximate: boolean;
  status: "scheduled" | "cancelled";
  edited: boolean;
  note: string | null;
  area: string;
  /** Empty when place_hidden is true. */
  meeting_point: string | null;
  map_url: string | null;
  place_hidden: boolean;
  distance_km: number | null;
  pace_min: number | null;
  pace_max: number | null;
  level: Level | null;
  run_type: RunType;
  women_only: boolean;
  coming_count: number;
  my_status: "coming" | "waiting_for_approval" | "approved" | "declined" | null;
  can_manage: boolean;
}

export async function listRuns(from: Date, to: Date, clubSlug?: string): Promise<Run[]> {
  const db = await getDb();
  const query = db.rpc("list_runs", {
    p_from: from.toISOString(),
    p_to: to.toISOString(),
    ...(clubSlug ? { p_club_slug: clubSlug } : {}),
  });
  // Postgres marks every field of a composite type as "can be empty". The view fills them in.
  return rows(query as unknown as PromiseLike<{ data: Run[] | null; error: null }>);
}

/** The coming runs that this person said yes to or asked to join, also the cancelled ones. */
export async function listMyRuns(): Promise<Run[]> {
  const db = await getDb();
  return rows(db.rpc("list_my_runs") as unknown as PromiseLike<{ data: Run[] | null; error: null }>);
}

export const getRun = cache(async (id: string): Promise<Run | null> => {
  if (!isId(id)) return null;
  const db = await getDb();
  return firstRow(db.rpc("get_run", { p_id: id }) as unknown as PromiseLike<{ data: Run[] | null; error: null }>);
});

export interface PersonComing {
  /** Empty when the runner has no name yet, or is under 18. */
  display_name: string | null;
  handle: string | null;
  is_me: boolean;
}

/** Empty unless the visitor is coming too. */
export async function listPeopleComing(runId: string): Promise<PersonComing[]> {
  const db = await getDb();
  return rows<PersonComing>(db.rpc("list_people_coming", { p_run_id: runId }));
}

export interface RunRequest {
  user_id: string;
  display_name: string | null;
  handle: string | null;
  status: string;
}

/** For the club leader of a women-only run. Empty for everyone else. */
export async function listRunRequests(runId: string): Promise<RunRequest[]> {
  const db = await getDb();
  return rows<RunRequest>(db.rpc("list_run_requests", { p_run_id: runId }));
}

/** The row of one date, as the club leader edits it. */
export async function getEditableRun(runId: string) {
  const db = await getDb();
  return firstRow(db.from("run_sessions").select("starts_at, note, area, meeting_point, map_url").eq("id", runId));
}

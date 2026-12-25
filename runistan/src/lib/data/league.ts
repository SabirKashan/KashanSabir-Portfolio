import "server-only";
import { cache } from "react";
import { getDb } from "@/lib/supabase/server";
import { firstRow, rows } from "./query";

const columns = "id, slug, name, open, races:season_races (race:races (id, slug, name, race_date, date_confirmed))" as const;

export const teamSize = 4;

/** The newest season comes first. */
export const listSeasons = cache(async () => {
  const db = await getDb();
  return rows(db.from("seasons").select(columns).order("created_at", { ascending: false }));
});

export async function getSeason(slug: string) {
  const db = await getDb();
  return firstRow(db.from("seasons").select(columns).eq("slug", slug));
}

export async function listLeague(seasonId: string) {
  const db = await getDb();
  return rows(db.rpc("list_league", { p_season_id: seasonId }));
}

/** One row for each person in your own team. Empty when you have none. */
export async function listMyTeam(seasonId: string) {
  const db = await getDb();
  return rows(db.rpc("list_my_team", { p_season_id: seasonId }));
}

export async function getTeamInvite(code: string) {
  const db = await getDb();
  return firstRow(db.rpc("get_team_invite", { p_code: code }));
}

export async function listTeamsToDecide() {
  const db = await getDb();
  const team = "id, company, name, status, created_at, season:seasons (name)" as const;
  const [waiting, decided] = await Promise.all([
    rows(db.from("teams").select(team).eq("status", "pending").order("created_at")),
    rows(db.from("teams").select(team).neq("status", "pending").order("created_at", { ascending: false }).limit(20)),
  ]);
  return { waiting, decided };
}

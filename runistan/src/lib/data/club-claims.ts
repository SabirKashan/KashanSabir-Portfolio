import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { getMyProfile, requireUser } from "@/lib/auth";
import { getDb } from "@/lib/supabase/server";
import { getClub, type Club } from "./places";
import { rows } from "./query";

/** Whether this person leads the club, or has asked to. */
export async function getMyClubStatus(clubId: string, userId: string): Promise<"leader" | "pending" | null> {
  const db = await getDb();
  const [leads, claims] = await Promise.all([
    rows(db.from("club_leaders").select("club_id").eq("club_id", clubId).eq("user_id", userId)),
    rows(db.from("club_claims").select("id").eq("club_id", clubId).eq("user_id", userId).eq("status", "pending")),
  ]);
  return leads.length > 0 ? "leader" : claims.length > 0 ? "pending" : null;
}

/** For the pages where a leader manages a club. They do not exist for anyone else. */
export async function requireLeader(slug: string): Promise<Club> {
  const user = await requireUser(`/clubs/${slug}/manage`);
  const [club, profile] = await Promise.all([getClub(slug), getMyProfile()]);
  if (!club) notFound();
  if (profile?.role !== "admin" && (await getMyClubStatus(club.id, user.id)) !== "leader") notFound();
  return club;
}

export const getMyMembership = cache(async (clubId: string, userId: string): Promise<"pending" | "member" | null> => {
  const db = await getDb();
  const [row] = await rows(db.from("club_members").select("status").eq("club_id", clubId).eq("user_id", userId));
  return (row?.status as "pending" | "member" | undefined) ?? null;
});

export async function countMembers(clubId: string): Promise<number> {
  const db = await getDb();
  const { data } = await db.rpc("count_club_members", { p_club_id: clubId });
  return data ?? 0;
}

/** Without a leader here, nobody can answer a request to join. */
export async function clubHasLeader(slug: string): Promise<boolean> {
  const db = await getDb();
  const { data } = await db.rpc("club_has_leader", { p_club_slug: slug });
  return data ?? false;
}

/** Everyone who is in the club or has asked, for its leaders. Empty for anyone else. */
export async function listMembers(clubId: string) {
  const db = await getDb();
  return rows(db.rpc("list_club_members", { p_club_id: clubId }));
}

/** The clubs that this person leads, also the ones that wait for the admin. */
export async function listMyClubs(userId: string) {
  const db = await getDb();
  const found = await rows(db.from("club_leaders").select("club:clubs (id, slug, name, status)").eq("user_id", userId));
  return found.map(({ club }) => club);
}

/** The clubs that this person is a member of or has asked to join. */
export async function listMyMemberships(userId: string) {
  const db = await getDb();
  return rows(
    db.from("club_members").select("status, club:clubs!inner (id, slug, name)").eq("user_id", userId).order("created_at"),
  );
}

export async function listClubWeeklyRuns(clubId: string) {
  const db = await getDb();
  return rows(
    db
      .from("weekly_runs")
      .select("id, title, weekday, start_time, time_is_approximate, active")
      .eq("club_id", clubId)
      .order("weekday")
      .order("start_time"),
  );
}

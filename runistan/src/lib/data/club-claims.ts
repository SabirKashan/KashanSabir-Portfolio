import "server-only";
import { getDb } from "@/lib/supabase/server";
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

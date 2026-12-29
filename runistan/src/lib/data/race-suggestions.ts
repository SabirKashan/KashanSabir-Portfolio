import "server-only";
import { getDb } from "@/lib/supabase/server";
import { firstRow, isId, rows } from "./query";

const DECIDED_SHOWN = 20;
const columns = `
  id, name, village, race_date, link, about, status, created_at,
  city:cities (id, slug, name, name_ur)
` as const;

/** The races that this person told us about. */
export async function listMySuggestions(userId: string) {
  const db = await getDb();
  return rows(db.from("race_suggestions").select(columns).eq("user_id", userId).order("created_at", { ascending: false }).limit(10));
}

// Row level security gives the rows of other people to an admin only.

export async function listSuggestions() {
  const db = await getDb();
  const all = `${columns}, person:profiles (handle, display_name, is_public)` as const;
  const [waiting, decided] = await Promise.all([
    rows(db.from("race_suggestions").select(all).eq("status", "pending").order("created_at")),
    rows(db.from("race_suggestions").select(all).neq("status", "pending").order("created_at", { ascending: false }).limit(DECIDED_SHOWN)),
  ]);
  return { waiting, decided };
}

export async function getSuggestion(id: string) {
  if (!isId(id)) return null;
  const db = await getDb();
  return firstRow(db.from("race_suggestions").select(columns).eq("id", id));
}

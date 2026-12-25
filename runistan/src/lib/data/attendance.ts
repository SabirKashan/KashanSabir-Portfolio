import "server-only";
import { getDb } from "@/lib/supabase/server";
import { isId, rows } from "./query";

/** The code of this moment, for the leader of the run. Empty when it is too early, too late, or not yours. */
export async function getAttendanceCode(runId: string): Promise<string | null> {
  if (!isId(runId)) return null;
  const db = await getDb();
  const { data } = await db.rpc("get_attendance_code", { p_session_id: runId });
  return data;
}

export async function listAttendance(runId: string) {
  const db = await getDb();
  return rows(db.rpc("list_attendance", { p_session_id: runId }));
}

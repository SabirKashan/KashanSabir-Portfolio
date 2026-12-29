"use server";

import type { Locale } from "@/i18n/config";
import { getEditableRun } from "@/lib/data/runs";
import type { FormState } from "@/lib/forms";
import { readForm } from "@/lib/form-reader";
import { fromPakistan } from "@/lib/time";
import { explain, failed, forUser, outcome } from "./shared";

/** "I'm coming". On a women-only run the database turns this into a request to the club leader. */
export async function joinRun(locale: Locale, runId: string): Promise<FormState> {
  return forUser(locale, async ({ t, db, user }) => {
    const { error } = await db.from("rsvps").insert({ session_id: runId, user_id: user.id });
    return error ? explain(t, error) : null;
  }, { quiet: true });
}

export async function leaveRun(locale: Locale, runId: string): Promise<FormState> {
  return forUser(locale, async ({ t, db, user }) => {
    const { error } = await db.from("rsvps").delete().eq("session_id", runId).eq("user_id", user.id);
    return error ? explain(t, error) : null;
  }, { quiet: true });
}

/** The club leader says yes or no to a request for a women-only run. */
export async function answerRequest(locale: Locale, runId: string, userId: string, status: "approved" | "declined"): Promise<FormState> {
  return forUser(locale, async ({ t, db }) =>
    outcome(t, await db.from("rsvps").update({ status }).eq("session_id", runId).eq("user_id", userId).select("user_id")),
    { quiet: true },
  );
}

/** Cancels one date, or brings it back. The other weeks are other rows, so they never change. */
export async function setRunStatus(locale: Locale, runId: string, status: "scheduled" | "cancelled"): Promise<FormState> {
  return forUser(locale, async ({ t, db }) =>
    outcome(t, await db.from("run_sessions").update({ status }).eq("id", runId).select("id"), t("run.saved")),
  );
}

export async function editRun(locale: Locale, runId: string, _: FormState, data: FormData): Promise<FormState> {
  return forUser(locale, async ({ t, db }) => {
    const current = await getEditableRun(runId);
    if (!current) return failed(t("form.error.generic"));

    const form = readForm(t, data);
    const startsAt = fromPakistan(form.day("day"), form.clock("time"));
    const isMoved = startsAt.getTime() !== new Date(current.starts_at).getTime();
    if (isMoved && startsAt <= new Date()) return failed(t("form.error.past"));

    const result = await db
      .from("run_sessions")
      .update({
        note: form.text("note", t("run.newNote"), 300),
        area: form.text("area", t("run.newArea"), 80),
        meeting_point: form.text("meeting_point", t("run.newPlace"), 160),
        map_url: form.link("map_url", t("run.newMap")),
        ...(isMoved ? { starts_at: startsAt.toISOString() } : {}),
      })
      .eq("id", runId)
      .select("id");
    return outcome(t, result, t("run.saved"));
  });
}

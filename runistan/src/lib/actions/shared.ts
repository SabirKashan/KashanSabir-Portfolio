import "server-only";
import { refresh } from "next/cache";
import { defaultLocale, isLocale } from "@/i18n/config";
import { createTranslate, type MessageKey, type Translate } from "@/i18n/translate";
import { getUser, type User } from "@/lib/auth";
import { forgetShared } from "@/lib/data/shared";
import { FormProblem } from "@/lib/form-reader";
import type { FormState } from "@/lib/forms";
import { getDb } from "@/lib/supabase/server";

type Db = Awaited<ReturnType<typeof getDb>>;

export interface Visit {
  t: Translate;
  db: Db;
}

export interface Session extends Visit {
  user: User;
}

export const failed = (message: string): FormState => ({ ok: false, message });
export const done = (message: string): FormState => ({ ok: true, message });

/** Runs an action that needs no account. A field that cannot be read becomes the answer of the form. */
export async function forAnyone(locale: unknown, run: (visit: Visit) => Promise<FormState>): Promise<FormState> {
  // The language comes from the page that holds the form. A changed value falls back to English.
  const t = createTranslate(isLocale(locale) ? locale : defaultLocale);
  try {
    return await run({ t, db: await getDb() });
  } catch (error) {
    if (error instanceof FormProblem) return failed(error.message);
    throw error;
  }
}

/**
 * Runs an action for a signed-in person. Anyone can call a server action by hand, so each one checks
 * who is asking, and the database checks the rules again.
 *
 * Visitors see the change at once, because the ready-made pages are thrown away. With "quiet" they stay.
 * That is only for changes that visitors see as a number or not at all, such as one more person who is
 * coming. Those show up within a few minutes. Never use it where a name or a place has to disappear.
 */
export async function forUser(
  locale: unknown,
  run: (session: Session) => Promise<FormState>,
  { quiet = false } = {},
): Promise<FormState> {
  return forAnyone(locale, async (visit) => {
    const user = await getUser();
    if (!user) return failed(visit.t("form.error.signIn"));
    try {
      return await run({ ...visit, user });
    } finally {
      // Also after an error, because a part of the change can be in the database already.
      if (!quiet) forgetShared();
      refresh();
    }
  });
}

export async function forAdmin(locale: unknown, run: (session: Session) => Promise<FormState>): Promise<FormState> {
  return forUser(locale, async (session) => {
    const { data } = await session.db.from("profiles").select("role").eq("user_id", session.user.id).maybeSingle();
    return data?.role === "admin" ? run(session) : failed(session.t("form.error.notAdmin"));
  });
}

/** The rules of the database, by the name that Postgres gives when one is broken. */
const rules: [name: string, message: MessageKey][] = [
  ["profiles_handle_taken", "form.error.handleTaken"],
  ["profiles_handle_format", "form.error.handleFormat"],
  ["profiles_name_no_contact", "form.error.nameContact"],
  ["profiles_public_needs_adult", "form.error.publicNeedsAdult"],
  ["run_sessions_note_no_contact", "form.error.contact"],
  ["race_reviews_body_no_contact", "form.error.contact"],
  ["result_claims_one_runner_idx", "form.error.alreadyClaimed"],
  ["result_claims_result_id_user_id_key", "form.error.alreadyAsked"],
  ["club_claims_one_pending_idx", "form.error.alreadyAsked"],
  ["run_is_closed", "run.closed"],
  ["races_slug_key", "form.error.slugTaken"],
  ["clubs_slug_key", "form.error.slugTaken"],
  ["weekly_runs_club_id_title_weekday_key", "form.error.sameRun"],
  ["race_distances_race_id_label_key", "form.error.sameLabel"],
  ["distance_has_results", "form.error.distanceHasResults"],
  ["clubs_no_contact", "form.error.contact"],
  ["weekly_runs_no_contact", "form.error.contact"],
  ["run_sessions_place_no_contact", "form.error.contact"],
  ["club_members_no_contact", "form.error.contact"],
  ["club_members_pkey", "form.error.alreadyAsked"],
  ["too_many_clubs", "form.error.tooManyClubs"],
  ["clubs_village_no_contact", "form.error.contact"],
  ["race_suggestions_no_contact", "form.error.contact"],
  ["too_many_races", "form.error.tooManyRaces"],
  ["last_leader", "form.error.lastLeader"],
  ["attendance_is_closed", "attend.closed"],
  ["code_is_old", "attend.old"],
  ["not_in_challenge", "form.error.notInChallenge"],
  ["challenge_is_closed", "form.error.challengeClosed"],
  ["run_in_future", "form.error.runInFuture"],
  ["too_many_runs", "form.error.tooManyRuns"],
  ["challenges_slug_key", "form.error.slugTaken"],
  ["seasons_slug_key", "form.error.slugTaken"],
  ["already_drawn", "form.error.alreadyDrawn"],
  ["draw_too_early", "form.error.drawTooEarly"],
  ["runs_are_waiting", "form.error.runsWaiting"],
  ["nobody_finished", "form.error.nobodyFinished"],
  ["season_is_closed", "form.error.seasonClosed"],
  ["team_is_full", "form.error.teamFull"],
  ["team_members_one_team", "form.error.oneTeam"],
  ["teams_name_taken", "form.error.teamTaken"],
  ["teams_no_contact", "form.error.contact"],
];

/** Turns an answer of the database into a sentence. An unknown problem goes to the server log. */
export function explain(t: Translate, error: { message: string }): FormState {
  const rule = rules.find(([name]) => error.message.includes(name));
  if (rule) return failed(t(rule[1]));
  console.error("A change was refused:", error.message);
  return failed(t("form.error.generic"));
}

/** The database answers "0 rows" when row level security hides the row from this person. */
export function outcome(t: Translate, result: { data: unknown[] | null; error: { message: string } | null }, message?: string): FormState {
  if (result.error) return explain(t, result.error);
  if (!result.data?.length) return failed(t("form.error.generic"));
  return message ? done(message) : null;
}

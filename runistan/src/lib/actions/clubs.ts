"use server";

import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { defaultLocale, isLocale, localePath, type Locale } from "@/i18n/config";
import { readClub, readWeeklyRun } from "@/lib/club-forms";
import { joinLevels } from "@/config/running";
import { readForm, slugFrom } from "@/lib/form-reader";
import type { FormState } from "@/lib/forms";
import { done, explain, failed, forUser, outcome } from "./shared";

const clubPath = (locale: unknown, slug: string, rest: string) =>
  localePath(isLocale(locale) ? locale : defaultLocale, `/clubs/${slug}/manage${rest}`);

/** "Claim this club". The admin reads the message and decides. */
export async function claimClub(locale: Locale, clubId: string, _: FormState, data: FormData): Promise<FormState> {
  return forUser(locale, async ({ t, db, user }) => {
    const message = readForm(t, data).needed("message", t("club.claimMessage"), 500);
    const { error } = await db.from("club_claims").insert({ club_id: clubId, user_id: user.id, message });
    return error ? explain(t, error) : done(t("club.claimSent"));
  }, { quiet: true });
}

export async function takeBackClubClaim(locale: Locale, clubId: string): Promise<FormState> {
  return forUser(locale, async ({ t, db, user }) => {
    const { error } = await db.from("club_claims").delete().eq("club_id", clubId).eq("user_id", user.id).eq("status", "pending");
    return error ? explain(t, error) : null;
  }, { quiet: true });
}

/** Someone registers a club and becomes its first leader. The admin approves it before others see it. */
export async function registerClub(locale: Locale, _: FormState, data: FormData): Promise<FormState> {
  let slug: string | null = null;
  const state = await forUser(locale, async ({ t, db }) => {
    const name = readForm(t, data).needed("name", t("admin.club.name"), 80);
    const details = { name, ...(await readClub(t, data)) };
    const base = slugFrom(name) || "club";
    // Another club can have the same name, and "new" is the address of the form itself.
    for (const address of [base, `${base}-${randomBytes(2).toString("hex")}`]) {
      if (address === "new") continue;
      const { data: made, error } = await db.rpc("register_club", { p_club: { ...details, slug: address } });
      if (!error) {
        slug = made;
        return null;
      }
      if (!error.message.includes("clubs_slug_key")) return explain(t, error);
    }
    return failed(t("form.error.slugTaken"));
  }, { quiet: true });
  if (slug) redirect(clubPath(locale, slug, "?saved=1"));
  return state;
}

export async function saveMyClub(locale: Locale, clubId: string, _: FormState, data: FormData): Promise<FormState> {
  return forUser(locale, async ({ t, db }) => {
    // The name is only in the form while the club waits for the admin.
    const name = readForm(t, data).text("name", t("admin.club.name"), 80);
    const { error } = await db.rpc("save_my_club", { p_club_id: clubId, p_club: { name, ...(await readClub(t, data)) } });
    return error ? explain(t, error) : done(t("admin.saved"));
  });
}

export async function saveClubRun(locale: Locale, club: { id: string; slug: string }, runId: string | null, _: FormState, data: FormData): Promise<FormState> {
  let isNew = false;
  const state = await forUser(locale, async ({ t, db }) => {
    const details = { club_id: club.id, ...readWeeklyRun(t, data) };
    const result = runId
      ? await db.from("weekly_runs").update(details).eq("id", runId).select("id")
      : await db.from("weekly_runs").insert(details).select("id");
    isNew = !runId && !!result.data?.length;
    return outcome(t, result, t("admin.saved"));
  });
  if (isNew) redirect(clubPath(locale, club.slug, "?saved=1"));
  return state;
}

// Members ---------------------------------------------------------------------------------------

/** Asks to join. The leaders see the answers, so they know who is asking. */
export async function joinClub(locale: Locale, clubId: string, _: FormState, data: FormData): Promise<FormState> {
  return forUser(locale, async ({ t, db, user }) => {
    const form = readForm(t, data);
    const level = form.needed("level", t("club.yourLevel"), 20);
    if (!joinLevels.some((known) => known === level)) return failed(t("form.error.generic"));
    const { error } = await db.from("club_members").insert({
      club_id: clubId,
      user_id: user.id,
      level,
      message: form.needed("message", t("club.aboutYou"), 300),
      show_city: form.ticked("city"),
    });
    return error ? explain(t, error) : null;
  }, { quiet: true });
}

export async function leaveClub(locale: Locale, clubId: string): Promise<FormState> {
  return forUser(locale, async ({ t, db, user }) => {
    const { error } = await db.from("club_members").delete().eq("club_id", clubId).eq("user_id", user.id);
    return error ? explain(t, error) : null;
  }, { quiet: true });
}

export async function acceptMember(locale: Locale, clubId: string, userId: string): Promise<FormState> {
  return forUser(locale, async ({ t, db }) =>
    outcome(t, await db.from("club_members").update({ status: "member" }).eq("club_id", clubId).eq("user_id", userId).select("user_id")),
    { quiet: true },
  );
}

export async function removeMember(locale: Locale, clubId: string, userId: string): Promise<FormState> {
  return forUser(locale, async ({ t, db }) =>
    outcome(t, await db.from("club_members").delete().eq("club_id", clubId).eq("user_id", userId).select("user_id")),
    { quiet: true },
  );
}

export async function setLeader(locale: Locale, clubId: string, userId: string, isLeader: boolean): Promise<FormState> {
  return forUser(locale, async ({ t, db }) => {
    const { error } = await db.rpc("set_club_leader", { p_club_id: clubId, p_user_id: userId, p_is_leader: isLeader });
    return error ? explain(t, error) : null;
  });
}

/** "I am here", after scanning the code of the club leader. */
export async function checkIn(locale: Locale, runId: string, code: string): Promise<FormState> {
  return forUser(locale, async ({ t, db }) => {
    const { error } = await db.rpc("check_in", { p_session_id: runId, p_code: code });
    return error ? explain(t, error) : done(t("attend.done"));
  }, { quiet: true });
}

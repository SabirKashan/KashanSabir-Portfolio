"use server";

import { redirect } from "next/navigation";
import { defaultLocale, isLocale, localePath, type Locale } from "@/i18n/config";
import { isId } from "@/lib/data/query";
import { readForm } from "@/lib/form-reader";
import type { FormState } from "@/lib/forms";
import { done, explain, forAdmin, forUser, outcome } from "./shared";

const path = (locale: unknown, rest: string) => localePath(isLocale(locale) ? locale : defaultLocale, rest);

export async function createTeam(locale: Locale, seasonId: string, _: FormState, data: FormData): Promise<FormState> {
  return forUser(locale, async ({ t, db }) => {
    const form = readForm(t, data);
    const { error } = await db.rpc("create_team", {
      p_season_id: seasonId,
      p_company: form.needed("company", t("league.company"), 60),
      p_name: form.needed("team", t("league.teamName"), 60),
    });
    return error ? explain(t, error) : null;
  });
}

export async function joinTeam(locale: Locale, code: string): Promise<FormState> {
  let joined = false;
  const state = await forUser(locale, async ({ t, db }) => {
    const { error } = await db.rpc("join_team", { p_code: code });
    joined = !error;
    return error ? explain(t, error) : null;
  });
  if (joined) redirect(path(locale, "/league"));
  return state;
}

export async function leaveTeam(locale: Locale, seasonId: string): Promise<FormState> {
  return forUser(locale, async ({ t, db, user }) => {
    const { error } = await db.from("team_members").delete().eq("season_id", seasonId).eq("user_id", user.id);
    return error ? explain(t, error) : null;
  });
}

// Admin -----------------------------------------------------------------------------------------

export async function saveSeason(locale: Locale, season: { id: string; slug: string } | null, _: FormState, data: FormData): Promise<FormState> {
  let slug: string | null = null;
  const state = await forAdmin(locale, async ({ t, db }) => {
    const form = readForm(t, data);
    const name = form.needed("name", t("admin.race.name"), 80);
    const details = { name, slug: season?.slug ?? form.slug("slug", t("admin.race.slug"), name), open: form.ticked("open") };
    const { data: saved, error } = season
      ? await db.from("seasons").update(details).eq("id", season.id).select("id, slug")
      : await db.from("seasons").insert(details).select("id, slug");
    if (error) return explain(t, error);

    const id = saved[0].id;
    const wanted = data.getAll("race").filter((race): race is string => typeof race === "string" && isId(race));
    const removed = await db.from("season_races").delete().eq("season_id", id);
    if (removed.error) return explain(t, removed.error);
    if (wanted.length > 0) {
      const added = await db.from("season_races").insert(wanted.map((race_id) => ({ season_id: id, race_id })));
      if (added.error) return explain(t, added.error);
    }
    slug = saved[0].slug;
    return done(t("admin.saved"));
  });
  if (slug && !season) redirect(path(locale, `/admin/league/${slug}?saved=1`));
  return state;
}

export async function decideTeam(locale: Locale, teamId: string, status: "approved" | "rejected"): Promise<FormState> {
  return forAdmin(locale, async ({ t, db }) => outcome(t, await db.from("teams").update({ status }).eq("id", teamId).select("id")));
}

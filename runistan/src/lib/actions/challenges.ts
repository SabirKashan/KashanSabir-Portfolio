"use server";

import { redirect } from "next/navigation";
import { env } from "@/config/env";
import { defaultLocale, isLocale, localePath, type Locale } from "@/i18n/config";
import { getUser } from "@/lib/auth";
import { goalTypes } from "@/lib/data/challenges";
import { FormProblem, readForm } from "@/lib/form-reader";
import { readOptionalPlace } from "@/lib/place-form";
import type { FormState } from "@/lib/forms";
import { signReading } from "@/lib/pictures/proof";
import { canRead, readScreenshot } from "@/lib/pictures/reader";
import { asBytea, readPicture } from "@/lib/pictures/upload";
import { formatDuration, parseDuration } from "@/lib/results/duration";
import { getDb } from "@/lib/supabase/server";
import { dayOf } from "@/lib/time";
import { done, explain, failed, forAdmin, forUser, outcome } from "./shared";

const path = (locale: unknown, rest: string) => localePath(isLocale(locale) ? locale : defaultLocale, rest);

export async function joinChallenge(locale: Locale, challengeId: string): Promise<FormState> {
  return forUser(locale, async ({ t, db, user }) => {
    const { error } = await db.from("challenge_members").insert({ challenge_id: challengeId, user_id: user.id });
    return error ? explain(t, error) : null;
  }, { quiet: true });
}

export async function leaveChallenge(locale: Locale, challengeId: string, _: FormState, data: FormData): Promise<FormState> {
  return forUser(locale, async ({ t, db, user }) => {
    if (!readForm(t, data).ticked("sure")) return failed(t("form.error.confirm"));
    const { error } = await db.from("challenge_members").delete().eq("challenge_id", challengeId).eq("user_id", user.id);
    return error ? explain(t, error) : null;
  });
}

const readRunPicture = (data: FormData) => readPicture(data.get("screenshot"), { format: "jpeg", longest: 1400, maxBytes: 1_400_000 });

/** What the reader saw, as text for the fields of the form. An empty text means that it is not in the picture. */
export interface RunReading {
  day: string;
  km: string;
  time: string;
  /** Goes back with the run, and proves to the database that nobody changed the numbers. */
  proof: string;
}

/** Reads a screenshot before the runner sends it. Null means that the runner types the numbers. */
export async function readRun(challengeId: string, data: FormData): Promise<RunReading | null> {
  const user = await getUser();
  if (!user || !canRead()) return null;
  const picture = await readRunPicture(data);
  if (!picture) return null;
  const db = await getDb();
  const { data: allowed, error } = await db.rpc("start_reading", { p_challenge_id: challengeId });
  if (error) console.error("The database did not start a reading:", error.message);
  if (!allowed) return null;

  const reading = await readScreenshot(picture, dayOf(new Date()));
  if (!reading) return null;
  const { day, km, seconds, sure } = reading;
  return {
    day: day ?? "",
    km: km?.toString() ?? "",
    time: seconds ? formatDuration(seconds) : "",
    proof: sure && day && km && seconds ? signReading(env.readerSecret!, user.id, challengeId, { day, km, seconds }, picture) : "",
  };
}

/** A run with its screenshot. The database decides if a person has to look at it. */
export async function logRun(locale: Locale, challengeId: string, _: FormState, data: FormData): Promise<FormState> {
  return forUser(locale, async ({ t, db }) => {
    const form = readForm(t, data);
    const day = form.day("day");
    const km = form.number("km", t("challenge.km"), { min: 0.1, max: 300 });
    if (km === null) throw new FormProblem(t("form.error.required", { field: t("challenge.km") }));
    const seconds = parseDuration(form.needed("time", t("challenge.time"), 12));
    if (!seconds) return failed(t("form.error.duration"));
    const image = await readRunPicture(data);
    if (!image) return failed(t("form.error.picture"));
    const { data: status, error } = await db.rpc("log_challenge_run", {
      p_challenge_id: challengeId,
      p_day: day,
      p_km: km,
      p_seconds: seconds,
      p_image: asBytea(image),
      p_proof: form.text("proof", "", 64) ?? undefined,
    });
    return error ? explain(t, error) : done(t(status === "approved" ? "challenge.sentCounts" : "challenge.sent"));
  }, { quiet: true });
}

export async function takeRunBack(locale: Locale, runId: string): Promise<FormState> {
  return forUser(locale, async ({ t, db }) => outcome(t, await db.from("challenge_runs").delete().eq("id", runId).select("id")));
}

// Admin -----------------------------------------------------------------------------------------

export async function saveChallenge(locale: Locale, challenge: { id: string; slug: string } | null, _: FormState, data: FormData): Promise<FormState> {
  let slug: string | null = null;
  const state = await forAdmin(locale, async ({ t, db }) => {
    const form = readForm(t, data);
    const name = form.needed("name", t("admin.race.name"), 80);
    const goal = goalTypes.find((type) => type === data.get("goal")) ?? goalTypes[0];
    const value = form.number("value", t("admin.challenge.value"), { min: 1, max: 10_000, whole: goal === "active_days" });
    if (value === null) throw new FormProblem(t("form.error.required", { field: t("admin.challenge.value") }));
    const colour = form.text("colour", t("admin.challenge.colour"), 7)?.toLowerCase() ?? "";
    const details = {
      name,
      slug: form.slug("slug", t("admin.race.slug"), name),
      brand: form.needed("brand", t("admin.challenge.brand"), 60),
      colour: /^#[0-9a-f]{6}$/.test(colour) ? colour : "#0b1f4b",
      city_id: await readOptionalPlace(t, data, t("admin.race.city")),
      starts_on: form.day("from"),
      ends_on: form.day("to"),
      goal_type: goal,
      goal_value: value,
      rules: form.text("rules", t("challenge.rules"), 2000),
      prizes: form.text("prizes", t("challenge.prizes"), 1000),
      prize_count: form.number("winners", t("admin.challenge.winners"), { min: 0, max: 100, whole: true }) ?? 0,
      published: form.ticked("published"),
    };
    if (details.ends_on < details.starts_on) return failed(t("form.error.dayOrder"));

    const file = data.get("logo");
    const hasLogo = file instanceof File && file.size > 0;
    const logo = hasLogo ? await readPicture(file, { format: "png", longest: 400, maxBytes: 300_000 }) : null;
    if (hasLogo && !logo) return failed(t("form.error.picture"));

    const { data: saved, error } = challenge
      ? await db.from("challenges").update(details).eq("id", challenge.id).select("id, slug")
      : await db.from("challenges").insert(details).select("id, slug");
    if (error) return explain(t, error);
    // A challenge is closed for changes after its draw.
    if (!saved.length) return failed(t("form.error.alreadyDrawn"));
    if (logo) {
      const kept = await db.from("challenge_logos").upsert({ challenge_id: saved[0].id, image: asBytea(logo) });
      if (kept.error) return explain(t, kept.error);
    }
    slug = saved[0].slug;
    return done(t("admin.saved"));
  });
  if (slug && slug !== challenge?.slug) redirect(path(locale, `/admin/challenges/${slug}?saved=1`));
  return state;
}

export async function decideRun(locale: Locale, runId: string, approve: boolean): Promise<FormState> {
  return forAdmin(locale, async ({ t, db }) => {
    const { error } = await db.rpc("decide_challenge_run", { p_run_id: runId, p_approve: approve });
    return error ? explain(t, error) : null;
  });
}

export async function drawPrizes(locale: Locale, challengeId: string, _: FormState, data: FormData): Promise<FormState> {
  return forAdmin(locale, async ({ t, db }) => {
    if (!readForm(t, data).ticked("sure")) return failed(t("form.error.confirm"));
    const { error } = await db.rpc("run_lucky_draw", { p_challenge_id: challengeId });
    return error ? explain(t, error) : done(t("admin.challenge.drawn"));
  });
}

"use server";

import { redirect } from "next/navigation";
import { defaultLocale, isLocale, localePath, type Locale } from "@/i18n/config";
import type { Translate } from "@/i18n/translate";
import { isId } from "@/lib/data/query";
import { FormProblem, readForm } from "@/lib/form-reader";
import { readPlace } from "@/lib/place-form";
import { readClub, readWeeklyRun } from "@/lib/club-forms";
import type { FormState } from "@/lib/forms";
import { done, explain, failed, forAdmin, outcome } from "./shared";

type Decision = "approved" | "rejected";

const adminPath = (locale: unknown, path: string) => localePath(isLocale(locale) ? locale : defaultLocale, `/admin${path}`);

// Decisions -------------------------------------------------------------------------------------

export async function decideClaim(locale: Locale, claimId: string, status: Decision): Promise<FormState> {
  return forAdmin(locale, async ({ t, db }) =>
    outcome(t, await db.from("result_claims").update({ status }).eq("id", claimId).select("id")),
  );
}

export async function decideReview(locale: Locale, reviewId: string, status: Decision): Promise<FormState> {
  return forAdmin(locale, async ({ t, db }) => {
    const { error } = await db.rpc("decide_review", { p_review_id: reviewId, p_approve: status === "approved" });
    return error ? explain(t, error) : null;
  });
}

/** Approving a claim makes the runner a leader of the club. Rejecting it later takes that away again. */
export async function decideClubClaim(locale: Locale, claimId: string, status: Decision): Promise<FormState> {
  return forAdmin(locale, async ({ t, db }) =>
    outcome(t, await db.from("club_claims").update({ status }).eq("id", claimId).select("id")),
  );
}

/** Says yes or no to a club that someone registered. Only an approved club is on the site. */
export async function decideClub(locale: Locale, clubId: string, status: Decision): Promise<FormState> {
  return forAdmin(locale, async ({ t, db }) =>
    outcome(t, await db.from("clubs").update({ status }).eq("id", clubId).select("id")),
  );
}

/** Says no to a race that someone told us about. Saying yes means making its page. */
export async function rejectSuggestion(locale: Locale, suggestionId: string): Promise<FormState> {
  return forAdmin(locale, async ({ t, db }) =>
    outcome(t, await db.from("race_suggestions").update({ status: "rejected" }).eq("id", suggestionId).select("id")),
  );
}

/** One tap. The result is gone from every page at once, and all open requests for it are closed. */
export async function setHidden(locale: Locale, resultId: string, hidden: boolean): Promise<FormState> {
  return forAdmin(locale, async ({ t, db }) =>
    outcome(t, await db.from("results").update({ hidden }).eq("id", resultId).select("id")),
  );
}

export async function refuseToHide(locale: Locale, requestId: string): Promise<FormState> {
  return forAdmin(locale, async ({ t, db }) =>
    outcome(t, await db.from("hide_requests").update({ status: "rejected" }).eq("id", requestId).select("id")),
  );
}

// Races -----------------------------------------------------------------------------------------

/** Reads the rows of the distances table. A new row without a name is an empty row. */
function readDistances(t: Translate, data: FormData) {
  const form = readForm(t, data);
  const distances = [];
  for (let i = 0; data.has(`distance.${i}.label`); i++) {
    const field = (name: string) => `distance.${i}.${name}`;
    const number = String(i + 1);
    const id = data.get(field("id"));
    const label = form.text(field("label"), t("admin.race.label", { number }), 60);
    if (form.ticked(field("remove")) || (!id && !label)) continue;
    if (!label) throw new FormProblem(t("form.error.required", { field: t("admin.race.label", { number }) }));

    const fee = (name: "feeMin" | "feeMax") =>
      form.number(field(name), `${label}, ${t(`admin.race.${name}`)}`, { min: 0, max: 1_000_000, whole: true });
    const [min, max] = [fee("feeMin"), fee("feeMax")];
    if (max !== null && (min === null || max < min)) throw new FormProblem(t("form.error.feeOrder"));

    distances.push({
      id: typeof id === "string" && isId(id) ? id : null,
      label,
      km: form.number(field("km"), `${label}, ${t("admin.race.km")}`, { min: 0.1, max: 999 }),
      fee_min_pkr: min,
      fee_max_pkr: max,
      note: form.text(field("note"), `${label}, ${t("admin.race.note")}`, 160),
      is_kids: form.ticked(field("kids")),
    });
  }
  return distances;
}

export async function saveRace(locale: Locale, race: { id: string; slug: string } | null, _: FormState, data: FormData): Promise<FormState> {
  let slug: string | null = null;
  const state = await forAdmin(locale, async ({ t, db }) => {
    const form = readForm(t, data);
    const name = form.needed("name", t("admin.race.name"), 120);
    const confirmed = form.ticked("confirmed");
    const day = form.day("date");
    const details = {
      name,
      slug: form.slug("slug", t("admin.race.slug"), name),
      organiser: form.needed("organiser", t("admin.race.organiser"), 120),
      city_id: await readPlace(t, data, t("admin.race.city")),
      // Without a confirmed date only the month counts.
      race_date: confirmed ? day : `${day.slice(0, 7)}-01`,
      date_confirmed: confirmed,
      venue: form.text("venue", t("admin.race.venue"), 160),
      signup_url: form.link("signup_url", t("admin.race.signUp")),
      source_url: form.link("source_url", t("admin.race.source")),
      last_checked_at: form.ticked("checked") ? new Date().toISOString() : null,
    };
    // This is the address of the form for a race that someone tells us about.
    if (details.slug === "new") return failed(t("form.error.slugTaken"));
    const { data: saved, error } = await db.rpc("save_race", {
      // The generated type does not know that this one can be empty: it is for a new race.
      p_race_id: (race?.id ?? null) as string,
      p_race: details,
      p_distances: readDistances(t, data),
    });
    if (error?.message.includes("foreign key")) return failed(t("form.error.distanceHasResults"));
    if (error) return explain(t, error);
    slug = saved;
    // A race that someone told us about is now on the site, so it leaves the list.
    const suggestion = form.text("suggestion", "", 36);
    if (!race && suggestion) await db.from("race_suggestions").update({ status: "approved" }).eq("id", suggestion);
    return done(t("admin.saved"));
  });
  // A new race, or a race with a new address, has its form on another page.
  if (slug && slug !== race?.slug) redirect(adminPath(locale, `/races/${slug}?saved=1`));
  return state;
}

export async function deleteRace(locale: Locale, raceId: string, _: FormState, data: FormData): Promise<FormState> {
  const state = await forAdmin(locale, async ({ t, db }) => {
    if (!readForm(t, data).ticked("sure")) return failed(t("form.error.confirm"));
    const result = await db.from("races").delete().eq("id", raceId).select("id");
    if (result.error?.message.includes("foreign key")) return failed(t("form.error.raceHasResults"));
    return outcome(t, result, t("admin.race.deleted"));
  });
  if (state?.ok) redirect(adminPath(locale, "/races?deleted=1"));
  return state;
}

// Weekly runs -----------------------------------------------------------------------------------

/** A change goes to every coming date that nobody has changed by hand. The database does that part. */
export async function saveWeeklyRun(locale: Locale, runId: string | null, _: FormState, data: FormData): Promise<FormState> {
  let newId: string | null = null;
  const state = await forAdmin(locale, async ({ t, db }) => {
    const details = { club_id: readForm(t, data).needed("club", t("admin.run.club"), 36), ...readWeeklyRun(t, data) };
    const result = runId
      ? await db.from("weekly_runs").update(details).eq("id", runId).select("id")
      : await db.from("weekly_runs").insert(details).select("id");
    if (!runId) newId = result.data?.[0]?.id ?? null;
    return outcome(t, result, t("admin.saved"));
  });
  if (newId) redirect(adminPath(locale, `/runs/${newId}?saved=1`));
  return state;
}

// Clubs -----------------------------------------------------------------------------------------

export async function saveClub(locale: Locale, club: { id: string; slug: string } | null, _: FormState, data: FormData): Promise<FormState> {
  let slug: string | null = null;
  const state = await forAdmin(locale, async ({ t, db }) => {
    const form = readForm(t, data);
    const name = form.needed("name", t("admin.club.name"), 80);
    const details = {
      name,
      slug: form.slug("slug", t("admin.club.slug"), name),
      ...(await readClub(t, data)),
      verified: form.ticked("verified"),
    };
    const result = club
      ? await db.from("clubs").update(details).eq("id", club.id).select("slug")
      : await db.from("clubs").insert(details).select("slug");
    slug = result.data?.[0]?.slug ?? null;
    return outcome(t, result, t("admin.saved"));
  });
  if (slug && slug !== club?.slug) redirect(adminPath(locale, `/clubs/${slug}?saved=1`));
  return state;
}

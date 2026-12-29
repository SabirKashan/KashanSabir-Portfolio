"use server";

import type { Locale } from "@/i18n/config";
import { reviewScores } from "@/lib/data/reviews";
import { readForm } from "@/lib/form-reader";
import type { FormState } from "@/lib/forms";
import { done, explain, failed, forAnyone, forUser } from "./shared";

/** "This is me". The admin still has to approve it. */
export async function claimResult(locale: Locale, resultId: string): Promise<FormState> {
  return forUser(locale, async ({ t, db, user }) => {
    const { error } = await db.from("result_claims").insert({ result_id: resultId, user_id: user.id });
    return error ? explain(t, error) : null;
  }, { quiet: true });
}

export async function takeBackClaim(locale: Locale, resultId: string): Promise<FormState> {
  return forUser(locale, async ({ t, db, user }) => {
    const { error } = await db.from("result_claims").delete().eq("result_id", resultId).eq("user_id", user.id);
    return error ? explain(t, error) : null;
  }, { quiet: true });
}

/** Anyone can send this, also without an account. */
export async function askToHide(locale: Locale, resultId: string, _: FormState, data: FormData): Promise<FormState> {
  return forAnyone(locale, async ({ t, db }) => {
    const form = readForm(t, data);
    const request = {
      result_id: resultId,
      reason: form.text("reason", t("result.hideReason"), 500),
      contact_email: form.email("email", t("result.hideEmail")),
    };
    const { error } = await db.from("hide_requests").insert(request);
    // The database takes no more requests when five are open, or when the result is hidden already.
    if (error?.message.includes("row-level security")) return failed(t("form.error.tooManyRequests"));
    return error ? explain(t, error) : done(t("result.hideSent"));
  });
}

export async function saveReview(locale: Locale, raceId: string, _: FormState, data: FormData): Promise<FormState> {
  return forUser(locale, async ({ t, db, user }) => {
    const scores = reviewScores.map((name) => Number(data.get(name)));
    if (!scores.every((score) => Number.isInteger(score) && score >= 1 && score <= 5)) return failed(t("form.error.scores"));
    const [course, water, timing, medal, value] = scores;
    const review = { course, water, timing, medal, value, body: readForm(t, data).text("body", t("reviews.body"), 300) };

    const changed = await db.from("race_reviews").update(review).eq("race_id", raceId).eq("user_id", user.id).select("id");
    if (changed.error) return explain(t, changed.error);
    if (changed.data.length > 0) return done(t("reviews.sent"));

    const { error } = await db.from("race_reviews").insert({ race_id: raceId, user_id: user.id, ...review });
    if (error?.message.includes("row-level security")) return failed(t("form.error.notOpen"));
    return error ? explain(t, error) : done(t("reviews.sent"));
  });
}

export async function deleteReview(locale: Locale, raceId: string): Promise<FormState> {
  return forUser(locale, async ({ t, db, user }) => {
    const { error } = await db.from("race_reviews").delete().eq("race_id", raceId).eq("user_id", user.id);
    return error ? explain(t, error) : null;
  });
}

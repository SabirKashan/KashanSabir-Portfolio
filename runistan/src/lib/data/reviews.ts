import "server-only";
import { getDb } from "@/lib/supabase/server";
import { firstRow, rows } from "./query";

/** What a runner scores from 1 to 5. */
export const reviewScores = ["course", "water", "timing", "medal", "value"] as const;
export type ReviewScore = (typeof reviewScores)[number];

export interface Review extends Record<ReviewScore, number> {
  id: string;
  body: string | null;
  created_at: string;
  /** Only when the writer has a public page. */
  reviewer_name: string | null;
  reviewer_handle: string | null;
}

export async function listReviews(raceId: string): Promise<Review[]> {
  const db = await getDb();
  return rows<Review>(db.rpc("list_race_reviews", { p_race_id: raceId }));
}

export interface ReviewSummary extends Record<ReviewScore, number | null> {
  review_count: number;
}

/** The averages are empty until there are 5 reviews. */
export async function getReviewSummary(raceId: string): Promise<ReviewSummary> {
  const db = await getDb();
  const summary = await firstRow<ReviewSummary>(db.rpc("get_race_review_summary", { p_race_id: raceId }));
  return summary ?? { review_count: 0, course: null, water: null, timing: null, medal: null, value: null };
}

/** What this visitor can do: write a first review, change their own one, or neither. */
export async function getMyReview(raceId: string, userId: string) {
  const db = await getDb();
  const [mine, allowed] = await Promise.all([
    firstRow(
      db
        .from("race_reviews")
        .select("id, course, water, timing, medal, value, body, status")
        .eq("race_id", raceId)
        .eq("user_id", userId),
    ),
    db.rpc("can_review_race", { p_race_id: raceId }),
  ]);
  return { mine, canReview: allowed.data === true };
}

import type { NextRequest } from "next/server";
import { notFound } from "next/navigation";
import { site } from "@/config/site";
import { defaultLocale, isLocale } from "@/i18n/config";
import { createTranslate } from "@/i18n/translate";
import { getMyProfile, getUser } from "@/lib/auth";
import { getProfile } from "@/lib/data/profiles";
import { getMyClaim, getResult } from "@/lib/data/results";
import { formatDay } from "@/lib/format";
import { drawShareCard } from "@/lib/pictures/share-card";
import { officialSeconds } from "@/lib/results/best-times";
import { formatDuration } from "@/lib/results/duration";

/**
 * The share card of one result. It exists only for an approved result. When the runner's page is
 * private, only the runner can get the card, and it does not show the address of that page.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/share/[resultId]">) {
  const { resultId } = await params;
  const result = await getResult(resultId);
  if (result?.claim_status !== "approved") notFound();

  const runner = result.runner_handle ? await getProfile(result.runner_handle) : await getOwnProfile(resultId);
  if (!runner) notFound();

  const lang = request.nextUrl.searchParams.get("lang");
  const locale = isLocale(lang) ? lang : defaultLocale;
  const t = createTranslate(locale);
  const address = site.url.replace(/^https?:\/\//, "");
  const png = await drawShareCard(locale, {
    race: result.race_name,
    date: formatDay(t, result.race_date, "plain"),
    time: formatDuration(officialSeconds(result)!),
    distance: t.data(result.distance_label),
    rank: result.overall_rank === null ? null : t("results.rank", { rank: result.overall_rank }),
    runner: runner.display_name ?? result.name,
    link: runner.is_public ? `${address}/r/${runner.handle}` : address,
  });
  return new Response(png, { headers: { "content-type": "image/png", "cache-control": "private, no-store" } });
}

/** The profile of the person who asks, when this result is theirs. */
async function getOwnProfile(resultId: string) {
  const user = await getUser();
  const claim = user && (await getMyClaim(resultId, user.id));
  return claim?.status === "approved" ? getMyProfile() : null;
}

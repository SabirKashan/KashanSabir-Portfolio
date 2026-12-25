import type { NextRequest } from "next/server";
import { notFound } from "next/navigation";
import { goalText } from "@/components/challenge-card";
import { defaultLocale, isLocale } from "@/i18n/config";
import { createTranslate } from "@/i18n/translate";
import { getMyProfile, getUser } from "@/lib/auth";
import { getChallenge, getLogo, getMyScore } from "@/lib/data/challenges";
import { formatDay } from "@/lib/format";
import { drawMedal } from "@/lib/pictures/medal";

/** The digital medal. Only a runner who reached the goal gets one. */
export async function GET(request: NextRequest, { params }: RouteContext<"/medal/[slug]">) {
  const { slug } = await params;
  const [challenge, user] = await Promise.all([getChallenge(slug), getUser()]);
  const score = challenge && user && (await getMyScore(challenge.id));
  if (!challenge || !score?.reached) notFound();
  const lang = request.nextUrl.searchParams.get("lang");
  const t = createTranslate(isLocale(lang) ? lang : defaultLocale);
  const [profile, logo] = await Promise.all([getMyProfile(), getLogo(challenge.id)]);
  const png = await drawMedal(t.locale, {
    name: challenge.name,
    brand: challenge.brand,
    colour: challenge.colour,
    logo,
    goal: goalText(t, challenge),
    finisher: t("card.finisher"),
    runner: profile?.display_name ?? t("profile.noName"),
    date: formatDay(t, challenge.ends_on, "plain"),
  });
  return new Response(png, { headers: { "content-type": "image/png", "cache-control": "private, no-store" } });
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppLink } from "@/components/link";
import { Page, PageTitle } from "@/components/page";
import { RacePlanner } from "@/components/race-planner";
import { WhatsAppButton } from "@/components/share";
import { Name } from "@/components/text";
import { site } from "@/config/site";
import { getTranslate } from "@/i18n/server";
import { cityName } from "@/lib/data/places";
import { getRace } from "@/lib/data/races";
import { groupOf } from "@/lib/distances";
import { formatRaceDate } from "@/lib/format";
import { pageMetadata } from "@/lib/metadata";
import { planDistances } from "@/lib/pacing";
import { isPast } from "@/lib/races";
import { dayOf } from "@/lib/time";

/** A race that is over, or without a distance to run, has no plan. */
async function getRaceToPlan(slug: string) {
  const race = await getRace(slug);
  if (!race || isPast(race, dayOf(new Date())) || planDistances(race.distances).length === 0) notFound();
  return race;
}

export async function generateMetadata({ params }: PageProps<"/[locale]/races/[slug]/plan">): Promise<Metadata> {
  const { slug } = await params;
  const [t, race] = await Promise.all([getTranslate(), getRaceToPlan(slug)]);
  return pageMetadata(t, {
    path: `/races/${slug}/plan`,
    title: t("plan.titleFor", { race: race.name }),
    description: t("plan.description"),
    image: `race/${slug}`,
  });
}

export default async function PlanPage({ params }: PageProps<"/[locale]/races/[slug]/plan">) {
  const { slug } = await params;
  const [t, race] = await Promise.all([getTranslate(), getRaceToPlan(slug)]);
  const path = `/races/${slug}/plan`;
  const urdu = t.locale === "ur";
  const distances = planDistances(race.distances).map((distance) => {
    const group = groupOf(distance);
    return { id: distance.id, km: distance.km, name: group === "other" || group === "longer" ? t.data(distance.label) : t(`distanceShort.${group}`) };
  });

  return (
    <Page nav="races" path={path} wide>
      <PageTitle
        note={t("plan.description")}
        more={
          <AppLink href={`/races/${slug}`} className="link link-row mt-1">
            <Name>{race.name}</Name>
          </AppLink>
        }
      >
        {t("plan.title")}
      </PageTitle>
      <RacePlanner
        race={{ slug, name: race.name, city: race.city.slug }}
        where={`${cityName(t.locale, race.city)} · ${formatRaceDate(t, race, "plain")}`}
        distances={distances}
        urdu={urdu}
        site={urdu ? site.nameUr : site.name}
        texts={{
          name: t("plan.name"),
          nameHint: t("plan.nameHint"),
          defaultName: t("plan.defaultName"),
          distance: t("races.distance"),
          goal: t("plan.goal"),
          myGoal: t("plan.myGoal"),
          look: t("plan.look"),
          looks: { navy: t("plan.looks.navy"), amber: t("plan.looks.amber"), green: t("plan.looks.green") },
          pace: t("plan.pace", { pace: "{pace}" }).replace(/[\u2068\u2069]/g, ""),
          km: t("units.km", { km: "{km}" }).replace(/[\u2068\u2069]/g, ""),
          splits: t("plan.splits"),
          splitsNote: t("plan.splitsNote"),
          finish: t("plan.finish"),
          share: t("plan.share"),
          save: t("plan.save"),
          alt: t("plan.alt", { name: "{name}", time: "{time}" }).replace(/[\u2068\u2069]/g, ""),
          note: t("plan.note", { address: new URL(site.url).host }),
          mark: t("races.distance"),
          time: t("plan.time"),
        }}
      />
      <div className="mt-6">
        <WhatsAppButton path={path} text={t("plan.shareText", { race: race.name })} />
      </div>
    </Page>
  );
}

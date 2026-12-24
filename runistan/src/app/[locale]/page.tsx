import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BestTimeCard } from "@/components/best-time";
import { AppLink } from "@/components/link";
import { Page, Section } from "@/components/page";
import { RaceCard } from "@/components/race-card";
import { ResultSearch } from "@/components/result-search";
import { RunCard } from "@/components/run-card";
import { Empty } from "@/components/text";
import { site } from "@/config/site";
import { isLocale } from "@/i18n/config";
import { getTranslate } from "@/i18n/server";
import { cityName, listCities, type City } from "@/lib/data/places";
import { listRaces } from "@/lib/data/races";
import { listRuns } from "@/lib/data/runs";
import { getBestTime } from "@/lib/forecast";
import { formatDayFromNow } from "@/lib/format";
import { pageMetadata } from "@/lib/metadata";
import { nextRace } from "@/lib/races";
import { addDays, dayOf, startOfDay } from "@/lib/time";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslate();
  const title = `${t.locale === "ur" ? site.nameUr : site.name}: ${t("meta.title")}`;
  return {
    ...pageMetadata(t, { path: "/", title, description: t("meta.description"), image: "home" }),
    title: { absolute: title },
  };
}

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  // An address that looks like a file, such as /old-logo.png, skips the proxy and arrives here as a language.
  if (!isLocale((await params).locale)) notFound();

  const t = await getTranslate();
  const now = new Date();
  const today = dayOf(now);
  const [races, cities, runs] = await Promise.all([
    listRaces(),
    listCities(),
    listRuns(startOfDay(today), startOfDay(addDays(today, 2))),
  ]);
  const race = nextRace(races, today);
  const city = cities.find(({ slug }) => slug === site.defaultCity) ?? cities[0];

  return (
    <Page nav="home" path="/">
      <h1 className="text-3xl">{t("home.title")}</h1>

      <section className="mt-6">
        <h2 className="mb-3 text-2xl">{t("home.nextRace")}</h2>
        {race ? (
          <RaceCard race={race} today={today} heading="h3">
            {/* The title is already a link to the race. This button is the same link, for the thumb. */}
            <AppLink href={`/races/${race.slug}`} aria-hidden tabIndex={-1} className="button button-main w-full">
              {t("home.seeRace")}
            </AppLink>
          </RaceCard>
        ) : (
          <Empty>{t("home.noRace")}</Empty>
        )}
        <AppLink href="/races" className="link link-row">
          {t("home.allRaces")}
        </AppLink>
      </section>

      <Section title={t("home.runsTitle")}>
        {[today, addDays(today, 1)].map((day) => {
          const all = runs.filter((run) => dayOf(new Date(run.starts_at)) === day);
          const toCome = all.filter((run) => new Date(run.starts_at) > now);
          return (
            <div key={day} className="mb-6">
              <p className="mb-2 font-semibold">{formatDayFromNow(t, day, today)}</p>
              {toCome.length > 0 ? (
                <ul className="space-y-3">
                  {toCome.map((run) => (
                    <li key={run.id}>
                      <RunCard run={run} now={now} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-soft">
                  {day !== today ? t("home.noRunsTomorrow") : t(all.length > 0 ? "home.noMoreRunsToday" : "home.noRunsToday")}
                </p>
              )}
            </div>
          );
        })}
        <AppLink href="/runs" className="link link-row">
          {t("home.allRuns")}
        </AppLink>
      </Section>

      {city && (
        <Section title={t("home.bestTimeTitle")}>
          <Suspense fallback={<div className="bib min-h-56 text-soft">{t("home.loadingHours")}</div>}>
            <BestTimeToday city={city} now={now} />
          </Suspense>
        </Section>
      )}

      <Section title={t("home.findTitle")}>
        <ResultSearch />
      </Section>
    </Page>
  );
}

/** Waits for Open-Meteo on its own, so a slow answer never holds up the rest of Home. */
async function BestTimeToday({ city, now }: { city: City; now: Date }) {
  const { locale } = await getTranslate();
  return <BestTimeCard plan={await getBestTime(city, now)} now={now} city={{ slug: city.slug, label: cityName(locale, city) }} />;
}

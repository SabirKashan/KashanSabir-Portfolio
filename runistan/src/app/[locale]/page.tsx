import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BestTimeCard } from "@/components/best-time";
import { ChallengeIcon, ClubsIcon, Lanes, LeagueIcon, MoonIcon } from "@/components/icons";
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

const tiles = [
  { key: "clubs", href: "/clubs", icon: ClubsIcon },
  { key: "challenges", href: "/challenges", icon: ChallengeIcon },
  { key: "league", href: "/league", icon: LeagueIcon },
  { key: "ramadan", href: `/ramadan/${site.defaultCity}`, icon: MoonIcon },
] as const;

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
      <div className="field-of-play field-tall">
        <Lanes />
        <h1 className="text-5xl min-[22rem]:text-6xl rtl:text-4xl">{t("home.title")}</h1>
        <h2 className="mt-7 mb-3 text-2xl text-mist">{t("home.nextRace")}</h2>
      </div>
      <section aria-label={t("home.nextRace")}>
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

      <ul className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map(({ key, href, icon: Icon }) => (
          <li key={key}>
            <AppLink href={href} className="panel flex h-full min-h-28 flex-col justify-between gap-3 p-4 hover:border-ink">
              <span className="grid size-11 place-items-center rounded-button bg-ink text-card">
                <Icon />
              </span>
              <span className="font-number text-xl leading-tight font-bold rtl:text-lg rtl:leading-loose">{t(`nav.${key}`)}</span>
            </AppLink>
          </li>
        ))}
      </ul>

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

      <section className="relative isolate mt-12 overflow-hidden rounded-card bg-ink px-5 py-7 text-card">
        <Lanes />
        <h2 className="text-4xl">{t("home.clubTitle")}</h2>
        <p className="mt-2 mb-5 text-mist">{t("home.clubText")}</p>
        <AppLink href="/clubs/new" className="button">
          {t("home.clubButton")}
        </AppLink>
      </section>
    </Page>
  );
}

/** Waits for Open-Meteo on its own, so a slow answer never holds up the rest of Home. */
async function BestTimeToday({ city, now }: { city: City; now: Date }) {
  const { locale } = await getTranslate();
  return <BestTimeCard plan={await getBestTime(city, now)} now={now} city={{ slug: city.slug, label: cityName(locale, city) }} />;
}

import type { ReactNode } from "react";
import { getTranslate } from "@/i18n/server";
import { cityName } from "@/lib/data/places";
import type { Race } from "@/lib/data/races";
import { formatRaceDate } from "@/lib/format";
import { planDistances } from "@/lib/pacing";
import { daysToGo } from "@/lib/races";
import { startOfDay, type Day } from "@/lib/time";
import { Countdown } from "./countdown";
import { AppLink } from "./link";
import { Skyline } from "./skyline";
import { Name } from "./text";

/** A city at the foot of a navy field, with a runner who crosses it. */
export function CityField({ city, children }: { city: string; children: ReactNode }) {
  return (
    <div className="hero">
      <div className="mx-auto max-w-4xl px-4 pt-4 md:pt-10">{children}</div>
      <Skyline city={city} className="mx-auto mt-2 w-full max-w-4xl md:mt-8" />
      <div aria-hidden className="hero-ground">
        <div className="hero-runner">
          <Runner />
        </div>
      </div>
    </div>
  );
}

/** Two drawings of the same runner. The style sheet shows one after the other. */
function Runner() {
  return (
    <svg width="40" height="48" viewBox="0 0 40 48" fill="none" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" className="rtl:-scale-x-100">
      <circle cx="25" cy="6.5" r="4.5" fill="currentColor" stroke="none" />
      <path d="M22.5 14 18 27" strokeWidth="6.5" />
      <g className="step">
        <path d="M22 15.5 30 22l6-4M21 15.5l-9 3-2 7M18.5 27l9 5-2 11 4 .5M17.5 27.500l-4 9L4 38l-1-4" />
      </g>
      <g className="step">
        <path d="M22 15.500l1 9 7 1M21 15.500l-5 7-5 0M18.5 27l3 9-5 9.5 4 .5M17.5 27.500l3 7-9 3-2 5" />
      </g>
    </svg>
  );
}

/** The first thing on Home: the next race, its city, and how long it still takes. */
export async function RaceHero({ race, today, now }: { race: Race; today: Day; now: Date }) {
  const t = await getTranslate();
  const days = daysToGo(race, today)!;
  const canPlan = planDistances(race.distances).length > 0;
  return (
    <CityField city={race.city.slug}>
      <h1 className="text-5xl min-[22rem]:text-6xl md:text-7xl rtl:text-4xl rtl:md:text-5xl">{t("home.title")}</h1>
      <section aria-label={t("home.nextRace")} className="mt-5">
        <article className="grid items-end gap-x-10 gap-y-4 md:grid-cols-2">
          <div>
            <p className="font-semibold text-main">{t("home.nextRace")}</p>
            <h2 className="mt-1 text-3xl md:text-4xl">
              <AppLink href={`/races/${race.slug}`} className="underline decoration-near decoration-2 underline-offset-4 hover:decoration-main">
                <Name>{race.name}</Name>
              </AppLink>
            </h2>
            <p className="mt-1 text-mist">
              {t("home.raceWhen", { date: formatRaceDate(t, race), city: cityName(t.locale, race.city) })}
            </p>
          </div>
          <div>
            {days > 0 ? (
              <>
                <p className="sr-only">{t("countdown.days", { count: days })}</p>
                <p aria-hidden className="mb-2 text-sm font-semibold text-mist">
                  {t("countdown.until")}
                </p>
                <Countdown
                  to={startOfDay(race.race_date).getTime()}
                  now={now.getTime()}
                  names={{ days: t("countdown.unit.days"), hours: t("countdown.unit.hours"), minutes: t("countdown.unit.minutes"), seconds: t("countdown.unit.seconds") }}
                />
              </>
            ) : (
              <p className="font-number text-5xl font-bold text-main rtl:text-3xl rtl:leading-loose">{t("countdown.today")}</p>
            )}
            <div className="mt-4 flex flex-wrap gap-3">
              <AppLink href={canPlan ? `/races/${race.slug}/plan` : `/races/${race.slug}`} className="button button-main flex-1">
                {t(canPlan ? "plan.open" : "home.seeRace")}
              </AppLink>
              <AppLink href="/races" className="button flex-1 border-card bg-ink text-card hover:bg-far">
                {t("home.allRaces")}
              </AppLink>
            </div>
          </div>
        </article>
      </section>
    </CityField>
  );
}

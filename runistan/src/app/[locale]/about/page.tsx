import type { Metadata } from "next";
import type { ReactNode } from "react";
import { BibArt, MedalArt, PhoneArt, TeamArt } from "@/components/art";
import { CityField } from "@/components/hero";
import { AppLink } from "@/components/link";
import { Page } from "@/components/page";
import { site } from "@/config/site";
import { getTranslate } from "@/i18n/server";
import { formatNumber } from "@/i18n/translate";
import { listCities, listClubs } from "@/lib/data/places";
import { listRaces } from "@/lib/data/races";
import { listRuns } from "@/lib/data/runs";
import { pageMetadata } from "@/lib/metadata";
import { splitRaces } from "@/lib/races";
import { addDays, dayOf, startOfDay } from "@/lib/time";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslate();
  return pageMetadata(t, { path: "/about", title: t("nav.about"), description: t("about.text"), image: "about" });
}

const parts: { key: "runners" | "clubs" | "brands" | "companies"; art: ReactNode; href: string }[] = [
  { key: "runners", art: <BibArt className="w-full" />, href: "/races" },
  { key: "clubs", art: <PhoneArt className="mx-auto h-56" />, href: "/clubs/new" },
  { key: "brands", art: <MedalArt className="mx-auto h-56" />, href: "/challenges" },
  { key: "companies", art: <TeamArt className="w-full" />, href: "/league" },
];

/** The page to show to a club, a brand or an organiser. Every number on it is counted when it opens. */
export default async function AboutPage() {
  const today = dayOf(new Date());
  const [t, races, clubs, cities, runs] = await Promise.all([
    getTranslate(),
    listRaces(),
    listClubs(),
    listCities(),
    listRuns(startOfDay(today), startOfDay(addDays(today, 7))),
  ]);
  const numbers = [
    { key: "races", value: splitRaces(races, today).upcoming.length },
    { key: "runs", value: runs.filter(({ status }) => status !== "cancelled").length },
    { key: "clubs", value: clubs.length },
    { key: "cities", value: cities.length },
  ] as const;

  return (
    <Page
      path="/about"
      wide
      hero={
        <CityField city={site.defaultCity}>
          <h1 className="max-w-2xl text-5xl min-[22rem]:text-6xl md:text-7xl rtl:text-4xl rtl:md:text-5xl">{t("about.title")}</h1>
          <p className="mt-4 max-w-xl text-lg text-mist">{t("about.text")}</p>
        </CityField>
      }
    >
      <dl className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {numbers.map(({ key, value }) => (
          <div key={key} className="panel flex flex-col-reverse justify-end p-4">
            <dt className="text-soft">{t(`about.numbers.${key}`)}</dt>
            <dd className="font-number text-6xl leading-none font-bold rtl:mb-4">{formatNumber(value)}</dd>
          </div>
        ))}
      </dl>

      {parts.map(({ key, art, href }, i) => (
        <section key={key} className="mt-14 grid items-center gap-6 md:grid-cols-2 md:gap-12">
          <div className={`rise rounded-card bg-ink p-8 ${i % 2 ? "md:order-2" : ""}`}>{art}</div>
          <div>
            <p className="font-semibold text-soft">{t(`about.${key}.for`)}</p>
            <h2 className="mt-1 text-4xl md:text-5xl rtl:text-3xl">{t(`about.${key}.title`)}</h2>
            <ul className="mt-4 space-y-2">
              {(["one", "two", "three"] as const).map((point) => (
                <li key={point} className="border-s-4 border-main ps-3">
                  {t(`about.${key}.points.${point}`)}
                </li>
              ))}
            </ul>
            <AppLink href={href} className="link link-row mt-2">
              {t(`about.${key}.link`)}
            </AppLink>
          </div>
        </section>
      ))}

      <section className="mt-14 rounded-card border-2 border-ink bg-card px-5 py-7 md:px-8">
        <h2 className="text-4xl rtl:text-3xl">{t("about.promise.title")}</h2>
        <ul className="mt-4 grid gap-4 md:grid-cols-3">
          {(["free", "honest", "private"] as const).map((key) => (
            <li key={key}>{t(`about.promise.${key}`)}</li>
          ))}
        </ul>
      </section>
    </Page>
  );
}

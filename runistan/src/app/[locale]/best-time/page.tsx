import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { OutLink } from "@/components/link";
import { Page, PageTitle, Section } from "@/components/page";
import { Notice } from "@/components/text";
import { FindTown, TownLinks } from "@/components/town-finder";
import { localePath } from "@/i18n/config";
import { getTranslate } from "@/i18n/server";
import { listCities } from "@/lib/data/places";
import { pageMetadata } from "@/lib/metadata";
import { findPlace, matchPlaces } from "@/lib/places";
import { one } from "@/lib/search-params";

const SHOWN = 24;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslate();
  return pageMetadata(t, { path: "/best-time", title: t("nav.bestTime"), description: t("place.pageText"), image: "home" });
}

/** The way to every town. A name that is clear goes straight to its page. */
export default async function FindTownPage({ searchParams }: PageProps<"/[locale]/best-time">) {
  const [t, params, cities] = await Promise.all([getTranslate(), searchParams, listCities()]);
  const target = one(params.for) === "ramadan" ? "ramadan" : "best-time";
  const town = one(params.town)?.trim().slice(0, 80) ?? "";
  const found = findPlace(cities, town);
  if (found) redirect(localePath(t.locale, `/${target}/${found.slug}`));
  const matches = matchPlaces(cities, town).slice(0, SHOWN);

  return (
    <Page path="/best-time">
      <PageTitle note={t("place.pageText")}>{t(target === "ramadan" ? "nav.ramadan" : "nav.bestTime")}</PageTitle>
      {town && matches.length === 0 && (
        <div className="mb-5">
          <Notice>{t("place.unknown")}</Notice>
        </div>
      )}
      <FindTown target={target} isMain />
      <Section title={t(matches.length > 0 ? "place.didYouMean" : "place.popular")}>
        <TownLinks target={target} cities={matches.length > 0 ? matches : cities.filter(({ featured }) => featured)} />
      </Section>
      <Section title={t("place.villageTitle")}>
        <p>{t("place.villageText")}</p>
      </Section>
      <p className="mt-4 text-sm text-soft">
        <OutLink href="https://www.geonames.org/" className="link link-row">
          {t("place.credit")}
        </OutLink>
      </p>
    </Page>
  );
}

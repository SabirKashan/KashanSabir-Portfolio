import type { Metadata } from "next";
import { SelectField } from "@/components/fields";
import { Filters } from "@/components/filters";
import { AppLink } from "@/components/link";
import { Page, PageTitle } from "@/components/page";
import { RaceCard } from "@/components/race-card";
import { Empty } from "@/components/text";
import { priceSteps } from "@/config/running";
import { getTranslate } from "@/i18n/server";
import { cityName } from "@/lib/data/places";
import { listRaces } from "@/lib/data/races";
import { formatMonth } from "@/lib/format";
import { pageMetadata } from "@/lib/metadata";
import { filterRaces, groupsOf, monthsOf, splitRaces, type RaceFilters } from "@/lib/races";
import { one, pathWith } from "@/lib/search-params";
import { dayOf } from "@/lib/time";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslate();
  return pageMetadata(t, { path: "/races", title: t("races.title"), description: t("races.description"), image: "races" });
}

export default async function RacesPage({ searchParams }: PageProps<"/[locale]/races">) {
  const [t, params, races] = await Promise.all([getTranslate(), searchParams, listRaces()]);
  const today = dayOf(new Date());
  const isPast = one(params.when) === "past";
  const list = splitRaces(races, today)[isPast ? "past" : "upcoming"];

  // Only offer what this list has, so a filter never leads to an empty page on its own.
  const cities = [...new Map(list.map(({ city }) => [city.slug, city])).values()];
  const groups = groupsOf(list.flatMap(({ distances }) => distances));
  const months = monthsOf(list);
  const filters: RaceFilters = {
    city: cities.find(({ slug }) => slug === one(params.city))?.slug ?? null,
    distance: groups.find((group) => group === one(params.distance)) ?? null,
    month: months.find((month) => month === one(params.month)) ?? null,
    price: priceSteps.find((price) => String(price) === one(params.price)) ?? null,
  };
  const shown = filterRaces(list, filters);
  const when = isPast ? { when: "past" } : {};

  const active = [
    filters.city && cityName(t.locale, cities.find(({ slug }) => slug === filters.city)!),
    filters.distance && t(`distance.${filters.distance}`),
    filters.month && formatMonth(t, filters.month),
    filters.price && t("filters.upTo", { amount: filters.price }),
  ].filter((text) => text !== null && text !== 0);

  return (
    <Page nav="races" path={pathWith("/races", { ...when, ...filters })} wide>
      <PageTitle
        more={
          <div className="mt-4 flex flex-wrap gap-2">
            <AppLink href="/results" className="button">
              {t("profile.find")}
            </AppLink>
            <AppLink href="/races/new" className="button">
              {t("nav.addRace")}
            </AppLink>
          </div>
        }
      >
        {t("races.title")}
      </PageTitle>

      <ul aria-label={t("races.whenLabel")} className="mb-4 flex gap-2">
        {([false, true] as const).map((past) => (
          <li key={String(past)} className="flex-1 sm:flex-none">
            <AppLink
              href={past ? "/races?when=past" : "/races"}
              aria-current={past === isPast ? "page" : undefined}
              className="button w-full aria-[current=page]:bg-ink aria-[current=page]:text-card"
            >
              {t(past ? "races.past" : "races.upcoming")}
            </AppLink>
          </li>
        ))}
      </ul>

      {list.length > 0 && (
        <Filters path="/races" active={active} clear={pathWith("/races", when)}>
          {isPast && <input type="hidden" name="when" value="past" />}
          <SelectField
            name="city"
            label={t("filters.city")}
            empty={t("filters.anyCity")}
            defaultValue={filters.city ?? ""}
            options={cities.map((city) => ({ value: city.slug, label: cityName(t.locale, city) }))}
          />
          <SelectField
            name="distance"
            label={t("filters.distance")}
            empty={t("filters.anyDistance")}
            defaultValue={filters.distance ?? ""}
            options={groups.map((group) => ({ value: group, label: t(`distance.${group}`) }))}
          />
          <SelectField
            name="month"
            label={t("filters.month")}
            empty={t("filters.anyMonth")}
            defaultValue={filters.month ?? ""}
            options={months.map((month) => ({ value: month, label: formatMonth(t, month) }))}
          />
          <SelectField
            name="price"
            label={t("filters.price")}
            empty={t("filters.anyPrice")}
            defaultValue={filters.price ? String(filters.price) : ""}
            options={priceSteps.map((price) => ({ value: String(price), label: t("filters.upTo", { amount: price }) }))}
          />
        </Filters>
      )}

      {shown.length > 0 ? (
        <ul className="grid gap-4 md:grid-cols-2">
          {shown.map((race) => (
            <li key={race.id}>
              <RaceCard race={race} today={today} />
            </li>
          ))}
        </ul>
      ) : (
        <Empty>{t(list.length > 0 ? "races.noMatch" : isPast ? "races.noPast" : "races.noUpcoming")}</Empty>
      )}
    </Page>
  );
}

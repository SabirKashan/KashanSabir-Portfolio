import type { Metadata } from "next";
import { CheckField, SelectField } from "@/components/fields";
import { Filters } from "@/components/filters";
import { AppLink } from "@/components/link";
import { Page, PageTitle } from "@/components/page";
import { RunCard } from "@/components/run-card";
import { Empty } from "@/components/text";
import { site } from "@/config/site";
import { getTranslate } from "@/i18n/server";
import { cityName, listCities, listClubs } from "@/lib/data/places";
import { levels, listRuns, type Run } from "@/lib/data/runs";
import { formatDayFromNow } from "@/lib/format";
import { pageMetadata } from "@/lib/metadata";
import { one, pathWith } from "@/lib/search-params";
import { addDays, dayOf, startOfDay } from "@/lib/time";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslate();
  return pageMetadata(t, { path: "/runs", title: t("runs.title"), description: t("runs.description"), image: "runs" });
}

export default async function RunsPage({ searchParams }: PageProps<"/[locale]/runs">) {
  const now = new Date();
  const today = dayOf(now);
  const [t, params, cities, clubs, runs] = await Promise.all([
    getTranslate(),
    searchParams,
    listCities(),
    listClubs(),
    listRuns(startOfDay(today), startOfDay(addDays(today, 7))),
  ]);

  const city = cities.find(({ slug }) => slug === one(params.city));
  const club = clubs.find(({ slug }) => slug === one(params.club));
  const level = levels.find((name) => name === one(params.level));
  const womenOnly = one(params.women) === "yes";
  const shown = runs.filter(
    (run) =>
      (!city || run.city_slug === city.slug) &&
      (!club || run.club_slug === club.slug) &&
      // A run for every level also fits a beginner.
      (!level || run.level === level || run.level === "all") &&
      (!womenOnly || run.women_only),
  );

  const days = new Map<string, Run[]>();
  for (const run of shown) {
    const day = dayOf(new Date(run.starts_at));
    days.set(day, [...(days.get(day) ?? []), run]);
  }

  const active = [
    city && cityName(t.locale, city),
    club?.name,
    level && t(`level.${level}`),
    womenOnly && t("filters.womenOnly"),
  ].filter((text) => typeof text === "string");

  return (
    <Page nav="runs" path={pathWith("/runs", { city: city?.slug, club: club?.slug, level, women: womenOnly ? "yes" : null })} wide>
      <PageTitle note={t("runs.intro")}>{t("runs.title")}</PageTitle>

      <Filters path="/runs" active={active} clear="/runs">
        <SelectField
          name="city"
          label={t("filters.city")}
          empty={t("filters.anyCity")}
          defaultValue={city?.slug ?? ""}
          // Only towns with a run, and the town that is already chosen.
          options={cities
            .filter((item) => item === city || runs.some((run) => run.city_slug === item.slug))
            .map((item) => ({ value: item.slug, label: cityName(t.locale, item) }))}
        />
        <SelectField
          name="club"
          label={t("filters.club")}
          empty={t("filters.anyClub")}
          defaultValue={club?.slug ?? ""}
          options={clubs.map((item) => ({ value: item.slug, label: item.name }))}
        />
        <SelectField
          name="level"
          label={t("filters.level")}
          empty={t("filters.anyLevel")}
          defaultValue={level ?? ""}
          options={levels.map((name) => ({ value: name, label: t(`level.${name}`) }))}
        />
        <CheckField name="women" label={t("filters.womenOnly")} defaultChecked={womenOnly} />
      </Filters>

      {!runs.some((run) => dayOf(new Date(run.starts_at)) === today) && runs.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-1 text-2xl">{formatDayFromNow(t, today, today)}</h2>
          <p className="text-soft">{t("home.noRunsToday")}</p>
        </section>
      )}

      {[...days].map(([day, list]) => (
        <section key={day} className="mb-8">
          <h2 className="mb-3 text-2xl">{formatDayFromNow(t, day, today)}</h2>
          <ul className="grid gap-3 md:grid-cols-2">
            {list.map((run) => (
              <li key={run.id}>
                <RunCard run={run} now={now} />
              </li>
            ))}
          </ul>
        </section>
      ))}

      {shown.length === 0 && (
        <NoRuns
          total={runs.length}
          levelIsUnknown={level !== undefined && runs.every((run) => run.level === null)}
          city={city && !runs.some((run) => run.city_slug === city.slug) ? cityName(t.locale, city) : null}
          other={cities.find(({ slug }) => slug === site.defaultCity && runs.some((run) => run.city_slug === slug))}
        />
      )}
    </Page>
  );
}

interface NoRunsProps {
  total: number;
  /** No club has told us the level of a run, so this filter can never find one. */
  levelIsUnknown: boolean;
  /** The chosen city, when it has no runs at all. */
  city: string | null;
  other?: Awaited<ReturnType<typeof listCities>>[number];
}

/** Says why there is nothing to show, and where to look next. */
async function NoRuns({ total, levelIsUnknown, city, other }: NoRunsProps) {
  const t = await getTranslate();
  if (total === 0) return <Empty>{t("runs.none")}</Empty>;
  if (city) {
    return (
      <Empty
        action={
          other && (
            <AppLink href={`/runs?city=${other.slug}`} className="button">
              {t("runs.tryCity", { city: cityName(t.locale, other) })}
            </AppLink>
          )
        }
      >
        {t("runs.noneInCity", { city })}
      </Empty>
    );
  }
  return <Empty>{t(levelIsUnknown ? "runs.noLevelYet" : "runs.noMatch")}</Empty>;
}

import type { Metadata } from "next";
import { AppLink } from "@/components/link";
import { Page, PageTitle, Section } from "@/components/page";
import { Pagination } from "@/components/pagination";
import { ResultCard } from "@/components/result-card";
import { ResultSearch } from "@/components/result-search";
import { Empty, Name } from "@/components/text";
import { pages } from "@/config/running";
import { getTranslate } from "@/i18n/server";
import { listLoadedResults, listRaces } from "@/lib/data/races";
import { searchResults } from "@/lib/data/results";
import { formatDay } from "@/lib/format";
import { pageMetadata } from "@/lib/metadata";
import { one, pageNumber, pathWith } from "@/lib/search-params";

const queryOf = (value: string | string[] | undefined) => (one(value) ?? "").trim().slice(0, 80);

export async function generateMetadata({ searchParams }: PageProps<"/[locale]/results">): Promise<Metadata> {
  const [t, params] = await Promise.all([getTranslate(), searchParams]);
  return pageMetadata(t, {
    path: "/results",
    title: t("results.title"),
    description: t("results.description"),
    image: "results",
    // A list of people with one name does not belong in Google.
    index: queryOf(params.q) === "",
  });
}

export default async function ResultsPage({ searchParams }: PageProps<"/[locale]/results">) {
  const [t, params, loaded] = await Promise.all([getTranslate(), searchParams, listLoadedResults()]);
  const query = queryOf(params.q);
  const page = pageNumber(params.page);

  return (
    <Page nav="results" path={pathWith("/results", { q: query, page: page > 1 ? page : null })} wide>
      <PageTitle>{t("results.title")}</PageTitle>
      <div className="max-w-xl">
        <ResultSearch query={query} main />
      </div>
      <div className="mt-6">
        {loaded.length === 0 ? (
          <Empty
            action={
              <AppLink href="/races" className="button">
                {t("home.allRaces")}
              </AppLink>
            }
          >
            {t("results.noneLoaded")}
          </Empty>
        ) : query ? (
          <Found query={query} page={page} />
        ) : (
          <LoadedRaces loaded={loaded} />
        )}
      </div>
    </Page>
  );
}

async function Found({ query, page }: { query: string; page: number }) {
  const t = await getTranslate();
  const { results, hasNext } = await searchResults(query, page);
  if (results.length === 0) return <Empty>{t("results.noneFound", { query })}</Empty>;
  return (
    <>
      <p role="status" className="mb-3 font-semibold">
        {hasNext
          ? t("results.foundMany", { count: page * pages.search })
          : t("results.found", { count: (page - 1) * pages.search + results.length })}
      </p>
      <ul className="grid gap-4 md:grid-cols-2">
        {results.map((result) => (
          <li key={result.id}>
            <ResultCard result={result} />
          </li>
        ))}
      </ul>
      <Pagination
        page={page}
        hasNext={hasNext}
        href={(next) => pathWith("/results", { q: query, page: next > 1 ? next : null })}
      />
    </>
  );
}

async function LoadedRaces({ loaded }: { loaded: Awaited<ReturnType<typeof listLoadedResults>> }) {
  const [t, races] = await Promise.all([getTranslate(), listRaces()]);
  const finishers = new Map<string, number>();
  for (const row of loaded) finishers.set(row.race_id, (finishers.get(row.race_id) ?? 0) + row.finishers);

  return (
    <Section title={t("results.loadedRaces")}>
      <ul className="max-w-xl divide-y divide-line border-y border-line">
        {races
          .filter(({ id }) => finishers.has(id))
          .reverse()
          .map((race) => (
            <li key={race.id}>
              <AppLink href={`/races/${race.slug}#results`} className="block py-3">
                <span className="link">
                  <Name>{race.name}</Name>
                </span>
                <span className="block text-soft">
                  {`${formatDay(t, race.race_date, "plain")}${t.locale === "ur" ? "، " : ", "}${t("races.finishers", { count: finishers.get(race.id)! })}`}
                </span>
              </AppLink>
            </li>
          ))}
      </ul>
    </Section>
  );
}

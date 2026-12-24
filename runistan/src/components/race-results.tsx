import { pages } from "@/config/running";
import { getTranslate } from "@/i18n/server";
import type { Race } from "@/lib/data/races";
import { listRaceResults } from "@/lib/data/results";
import { isPast } from "@/lib/races";
import { officialSeconds } from "@/lib/results/best-times";
import { formatDuration } from "@/lib/results/duration";
import { pathWith } from "@/lib/search-params";
import { dayOf } from "@/lib/time";
import { AppLink } from "./link";
import { Pagination } from "./pagination";
import { Section } from "./page";
import { Empty, Name } from "./text";

interface RaceResultsProps {
  race: Race;
  /** How many finishers each distance has. */
  finishers: Map<string, number>;
  distanceId?: string;
  pageNumber: number;
}

/** The results of one race. Before race day there is nothing to say about them. */
export async function RaceResults({ race, finishers, distanceId, pageNumber }: RaceResultsProps) {
  const t = await getTranslate();
  if (finishers.size === 0) {
    if (!isPast(race, dayOf(new Date()))) return null;
    return (
      <Section title={t("races.resultsTitle")}>
        <Empty>{t("races.noResults")}</Empty>
      </Section>
    );
  }

  const distances = race.distances.filter(({ id }) => finishers.has(id));
  const chosen = distances.find(({ id }) => id === distanceId) ?? distances[0];
  const { results, hasNext } = await listRaceResults(race.id, chosen.id, pageNumber);
  const href = (distance: string, page = 1) =>
    `${pathWith(`/races/${race.slug}`, { distance, page: page > 1 ? page : null })}#results`;

  return (
    // Google may list the race, but not the names of the people who ran it.
    <div id="results" data-nosnippet="">
      <Section title={t("races.resultsTitle")}>
        {distances.length > 1 && (
          <ul className="mb-3 flex flex-wrap gap-2">
            {distances.map((distance) => (
              <li key={distance.id}>
                <AppLink
                  href={href(distance.id)}
                  aria-current={distance === chosen ? "true" : undefined}
                  className="button aria-[current=true]:bg-ink aria-[current=true]:text-card"
                >
                  <Name>{t.data(distance.label)}</Name>
                </AppLink>
              </li>
            ))}
          </ul>
        )}
        <p className="mb-2 text-soft">{t("races.finishers", { count: finishers.get(chosen.id)! })}</p>
        <ol start={(pageNumber - 1) * pages.results + 1} className="divide-y divide-line rounded-card border border-line bg-card">
          {results.map((result) => (
            <li key={result.id}>
              <AppLink href={`/results/${result.id}`} className="flex min-h-12 items-center gap-3 px-4 py-2 hover:bg-page">
                <span className="w-9 shrink-0 text-soft tabular-nums">{result.overall_rank}</span>
                <span className="min-w-0 flex-1 font-semibold [overflow-wrap:anywhere]">
                  <Name>{result.name}</Name>
                </span>
                <span className="font-number text-2xl leading-none font-bold">{formatDuration(officialSeconds(result)!)}</span>
              </AppLink>
            </li>
          ))}
        </ol>
        <Pagination page={pageNumber} hasNext={hasNext} href={(page) => href(chosen.id, page)} />
      </Section>
    </div>
  );
}

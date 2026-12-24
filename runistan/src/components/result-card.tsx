import { getTranslate } from "@/i18n/server";
import type { Result } from "@/lib/data/results";
import { formatDay } from "@/lib/format";
import { officialSeconds } from "@/lib/results/best-times";
import { formatDuration } from "@/lib/results/duration";
import { AppLink } from "./link";
import { Name } from "./text";

/** The finish time is the largest thing on the bib of a result. */
export function FinishTime({ result }: { result: Result }) {
  return <p className="bib-number">{formatDuration(officialSeconds(result)!)}</p>;
}

interface ResultCardProps {
  result: Result;
  heading?: "h2" | "h3";
  /** On a runner's page every result has the same name, so the race comes first. */
  lead?: "runner" | "race";
}

export async function ResultCard({ result, heading: Heading = "h2", lead = "runner" }: ResultCardProps) {
  const t = await getTranslate();
  const [title, line] = lead === "runner" ? [result.name, result.race_name] : [result.race_name, null];
  return (
    <article className="bib">
      <p className="mb-2 flex flex-wrap justify-between gap-x-4 font-semibold">
        <span>
          <Name>{t.data(result.distance_label)}</Name>
        </span>
        <span className="text-soft">{formatDay(t, result.race_date, "plain")}</span>
      </p>
      <FinishTime result={result} />
      <Heading className="mt-3 text-2xl">
        <AppLink href={`/results/${result.id}`} className="bib-link">
          <Name>{title}</Name>
        </AppLink>
      </Heading>
      {line && (
        <p>
          <Name>{line}</Name>
        </p>
      )}
      <ResultFacts result={result} />
    </article>
  );
}

async function ResultFacts({ result }: { result: Result }) {
  const t = await getTranslate();
  return (
    <ul className="dots mt-1 text-soft">
      {result.overall_rank !== null && <li>{t("results.rank", { rank: result.overall_rank })}</li>}
      {result.gender_rank !== null && result.gender && (
        <li>{t(result.gender === "M" ? "results.genderRankM" : "results.genderRankF", { rank: result.gender_rank })}</li>
      )}
      <li>{t("results.bib", { bib: result.bib })}</li>
    </ul>
  );
}

import { SendButton } from "@/components/action-form";
import { PendingLink } from "@/components/pending-link";
import { localePath, type Locale } from "@/i18n/config";
import type { Translate } from "@/i18n/translate";
import type { CsvDistance, CsvReport, RowError, RowProblem } from "@/lib/results/csv";
import { formatDuration } from "@/lib/results/duration";

// These parts are made by a server action. There the language of the page is not known, so "t" comes in
// as a prop.

type GoodReport = Extract<CsvReport, { ok: true }>;

const SHOWN_ERRORS = 200;
const SHOWN_RESULTS = 5;

/** What the file holds, before anything is saved. */
export function ImportPreview({ t, report, distances, mark }: { t: Translate; report: GoodReport; distances: CsvDistance[]; mark: string }) {
  const { results, errors, ignoredColumns } = report;
  return (
    <div className="mt-6 space-y-6">
      <div>
        <p className="text-xl font-semibold">{t("admin.csv.good", { count: results.length })}</p>
        <p className={errors.length > 0 ? "font-semibold text-bad" : ""}>
          {errors.length > 0 ? t("admin.csv.bad", { count: errors.length }) : t("admin.csv.noErrors")}
        </p>
        {ignoredColumns.length > 0 && <p className="mt-1 text-soft">{t("admin.csv.ignored", { columns: ignoredColumns.join(", ") })}</p>}
      </div>

      {errors.length > 0 && <Errors t={t} errors={errors} />}

      {results.length > 0 && (
        <>
          <div>
            <h2 className="mb-2 text-xl">{t("admin.csv.firstRows")}</h2>
            <ul className="divide-y divide-line border-y border-line">
              {results.slice(0, SHOWN_RESULTS).map((result) => (
                <li key={`${result.race_distance_id}${result.bib}`} className="py-2">
                  <p className="flex justify-between gap-4 font-semibold">
                    <bdi className="min-w-0 [overflow-wrap:anywhere]">{result.name}</bdi>
                    <span>{formatDuration((result.chip_seconds ?? result.gun_seconds)!)}</span>
                  </p>
                  <ul className="dots text-soft">
                    <li>{t("results.bib", { bib: result.bib })}</li>
                    <li>{t.data(distances.find(({ id }) => id === result.race_distance_id)!.label)}</li>
                    {result.overall_rank !== null && <li>{t("results.rank", { rank: result.overall_rank })}</li>}
                  </ul>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <SendButton name="save" value={mark} sendingText={t("form.sending")} className="button button-main w-full">
              {t("admin.csv.save", { count: results.length })}
            </SendButton>
            <p className="mt-2 text-sm text-soft">{t("admin.csv.again")}</p>
          </div>
        </>
      )}
    </div>
  );
}

/** After saving: the rows that were left out, and the way to the race page. */
export function SavedImport({ t, locale, slug, errors }: { t: Translate; locale: Locale; slug: string; errors: RowError[] }) {
  return (
    <div className="mt-4 space-y-6">
      <PendingLink href={localePath(locale, `/races/${slug}#results`)} className="button">
        {t("admin.csv.seeRace")}
      </PendingLink>
      {errors.length > 0 && (
        <div>
          <p className="mb-2 font-semibold">{t("admin.csv.savedErrors")}</p>
          <Errors t={t} errors={errors} />
        </div>
      )}
    </div>
  );
}

function Errors({ t, errors }: { t: Translate; errors: RowError[] }) {
  return (
    <>
      <table className="w-full border-y border-line">
        <thead>
          <tr className="border-b border-line text-start">
            <th scope="col" className="w-20 py-2 text-start">
              {t("admin.csv.row")}
            </th>
            <th scope="col" className="py-2 text-start">
              {t("admin.csv.problem")}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {errors.slice(0, SHOWN_ERRORS).map(({ row, problems }) => (
            <tr key={row}>
              <th scope="row" className="py-2 text-start align-top tabular-nums">
                {row}
              </th>
              <td className="py-2 [overflow-wrap:anywhere]">
                {problems.map((problem, i) => (
                  <p key={i}>{problemText(t, problem)}</p>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {errors.length > SHOWN_ERRORS && <p className="mt-2">{t("admin.csv.moreErrors", { count: errors.length - SHOWN_ERRORS })}</p>}
    </>
  );
}

function problemText(t: Translate, problem: RowProblem): string {
  if (problem.code === "double_bib") return t("admin.csv.rowProblem.double_bib", { value: problem.value, row: String(problem.row) });
  return "value" in problem
    ? t(`admin.csv.rowProblem.${problem.code}`, { value: problem.value })
    : t(`admin.csv.rowProblem.${problem.code}`);
}

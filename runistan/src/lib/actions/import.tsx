"use server";

import { createHash } from "node:crypto";
import { ImportPreview, SavedImport } from "@/components/admin/import-report";
import { resultImport } from "@/config/running";
import type { Locale } from "@/i18n/config";
import type { Translate } from "@/i18n/translate";
import { isId } from "@/lib/data/query";
import type { FormState } from "@/lib/forms";
import { decodeCsv, readResultsCsv, type FileProblem } from "@/lib/results/csv";
import { explain, failed, forAdmin } from "./shared";

/**
 * Reads the result file of one race. The first time it only shows what it found. The "Save" button in
 * that preview sends the same file again, with a mark that proves that it is the file that was checked.
 */
export async function importResults(locale: Locale, _: FormState, data: FormData): Promise<FormState> {
  return forAdmin(locale, async ({ t, db }) => {
    const [raceId, file] = [data.get("race"), data.get("file")];
    if (typeof raceId !== "string" || !isId(raceId)) return failed(t("admin.csv.fileProblem.no_race"));
    if (!(file instanceof File) || file.size === 0) return failed(t("admin.csv.fileProblem.no_file"));
    if (data.get("agreed") !== "yes") return failed(t("admin.csv.fileProblem.not_agreed"));
    if (file.size > resultImport.maxBytes) return failed(t("admin.csv.fileProblem.too_big"));

    const text = decodeCsv(new Uint8Array(await file.arrayBuffer()));
    if (text === null) return failed(t("admin.csv.fileProblem.not_text"));
    const race = await db
      .from("races")
      .select("slug, distances:race_distances (id, label, km, is_kids)")
      .eq("id", raceId)
      .single();
    if (race.error) return explain(t, race.error);

    const report = readResultsCsv(text, race.data.distances);
    if (!report.ok) return failed(fileProblem(t, report.problem));

    const mark = createHash("sha256").update(JSON.stringify([raceId, text, race.data.distances])).digest("hex");
    const wantsToSave = data.has("save");
    if (!wantsToSave || data.get("save") !== mark) {
      return {
        ok: !wantsToSave,
        message: t(wantsToSave ? "admin.csv.changed" : "admin.csv.nothingSaved"),
        details: <ImportPreview t={t} report={report} distances={race.data.distances} mark={mark} />,
      };
    }

    // One statement, so either every good row is saved or none. A bib that is already there gets the
    // new values. "hidden" is not in the list, so a hidden result stays hidden.
    const { error } = await db
      .from("results")
      .upsert(report.results.map((result) => ({ race_id: raceId, ...result })), { onConflict: "race_distance_id,bib" });
    if (error) return explain(t, error);
    return {
      ok: true,
      message: t("admin.csv.saved", { count: report.results.length }),
      details: <SavedImport t={t} locale={t.locale} slug={race.data.slug} errors={report.errors} />,
    };
  });
}

function fileProblem(t: Translate, problem: FileProblem): string {
  switch (problem.code) {
    case "missing_columns":
      return t("admin.csv.fileProblem.missing_columns", { columns: problem.columns.join(", ") });
    case "too_many_rows":
      return t("admin.csv.fileProblem.too_many_rows", { max: problem.max });
    default:
      return t(`admin.csv.fileProblem.${problem.code}`);
  }
}

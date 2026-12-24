import { ActionForm } from "@/components/action-form";
import { AdminPage, adminMetadata } from "@/components/admin/admin-page";
import { CheckField, SelectField, Submit } from "@/components/fields";
import { FileInput } from "@/components/file-input";
import { Empty } from "@/components/text";
import { resultImport } from "@/config/running";
import { getTranslate } from "@/i18n/server";
import { importResults } from "@/lib/actions/import";
import { requireAdmin } from "@/lib/auth";
import { listRaces } from "@/lib/data/races";
import { formatRaceDate } from "@/lib/format";
import { resultColumns } from "@/lib/results/csv";
import { dayOf } from "@/lib/time";

export const generateMetadata = adminMetadata("admin.csv.title");

export default async function ImportPage() {
  await requireAdmin();
  const [t, races] = await Promise.all([getTranslate(), listRaces()]);
  const today = dayOf(new Date());
  // Only a race that has started can have results. The newest one is on top.
  const started = races.filter((race) => race.date_confirmed && race.race_date <= today).reverse();

  return (
    <AdminPage title={t("admin.csv.title")} path="/import">
      <p>{t("admin.csv.text")}</p>
      <p lang="en" dir="ltr" className="mt-1 mb-5 font-semibold [overflow-wrap:anywhere]">
        {resultColumns.join(", ")}
      </p>
      {started.length === 0 ? (
        <Empty>{t("admin.csv.noRaces")}</Empty>
      ) : (
        <ActionForm action={importResults.bind(null, t.locale)} className="space-y-5">
          <SelectField
            name="race"
            label={t("admin.csv.race")}
            empty={t("admin.csv.chooseRace")}
            required
            options={started.map((race) => ({ value: race.id, label: `${race.name} (${formatRaceDate(t, race)})` }))}
          />
          <div>
            <label htmlFor="csv-file" className="mb-1.5 block font-semibold">
              {t("admin.csv.file")}
            </label>
            <FileInput
              id="csv-file"
              name="file"
              accept=".csv,text/csv,text/plain"
              required
              maxBytes={resultImport.maxBytes}
              tooBig={t("admin.csv.fileProblem.too_big")}
              className="field"
            />
          </div>
          <CheckField name="agreed" label={t("admin.csv.agreed")} required />
          <Submit className="w-full">{t("admin.csv.check")}</Submit>
        </ActionForm>
      )}
    </AdminPage>
  );
}

import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { AdminPage, adminMetadata } from "@/components/admin/admin-page";
import { CheckField, SelectField, Submit, TextField } from "@/components/fields";
import { getTranslate } from "@/i18n/server";
import { saveWeeklyRun } from "@/lib/actions/admin";
import { requireAdmin } from "@/lib/auth";
import { getWeeklyRun } from "@/lib/data/admin";
import { listClubs } from "@/lib/data/places";
import { isId } from "@/lib/data/query";
import { levels, runTypes } from "@/lib/data/runs";
import { paceInputValue, weekdayName } from "@/lib/format";

export const generateMetadata = adminMetadata("admin.runs");

export default async function AdminRunPage({ params, searchParams }: PageProps<"/[locale]/admin/runs/[id]">) {
  await requireAdmin();
  const [{ id }, search] = await Promise.all([params, searchParams]);
  const [t, run, clubs] = await Promise.all([getTranslate(), isId(id) ? getWeeklyRun(id) : null, listClubs()]);
  if (!run && id !== "new") notFound();

  return (
    <AdminPage
      title={t(run ? "admin.run.editTitle" : "admin.run.addTitle")}
      path={`/runs/${id}`}
      back={{ href: "/admin/runs", label: t("admin.runs") }}
      message={search.saved ? t("admin.saved") : null}
    >
      {run && <p className="mb-5">{t("admin.run.text")}</p>}
      <ActionForm action={saveWeeklyRun.bind(null, t.locale, run?.id ?? null)} className="space-y-5">
        <SelectField
          name="club"
          label={t("admin.run.club")}
          defaultValue={run?.club_id}
          options={clubs.map((club) => ({ value: club.id, label: club.name }))}
        />
        <TextField name="title" label={t("admin.run.title")} defaultValue={run?.title} maxLength={80} dir="auto" />
        <SelectField
          name="weekday"
          label={t("admin.run.weekday")}
          defaultValue={String(run?.weekday ?? 1)}
          options={[1, 2, 3, 4, 5, 6, 7].map((day) => ({ value: String(day), label: weekdayName(t, day) }))}
        />
        <TextField type="time" name="time" label={t("admin.run.time")} defaultValue={run?.start_time.slice(0, 5)} />
        <CheckField name="about" label={t("admin.run.about")} defaultChecked={run?.time_is_approximate} />
        <TextField name="area" label={t("admin.run.area")} hint={t("admin.run.areaHint")} defaultValue={run?.area} maxLength={80} dir="auto" />
        <TextField name="place" label={t("admin.run.place")} defaultValue={run?.meeting_point} maxLength={160} dir="auto" />
        <TextField type="url" name="map" label={t("admin.run.map")} defaultValue={run?.map_url ?? ""} optional dir="ltr" />
        <TextField name="km" label={t("admin.run.km")} defaultValue={run?.distance_km ?? ""} inputMode="decimal" optional dir="ltr" />
        <TextField name="paceMin" label={t("admin.run.paceMin")} defaultValue={paceInputValue(run?.pace_min ?? null)} optional dir="ltr" />
        <TextField name="paceMax" label={t("admin.run.paceMax")} defaultValue={paceInputValue(run?.pace_max ?? null)} optional dir="ltr" />
        <SelectField
          name="level"
          label={t("admin.run.level")}
          empty={t("admin.run.unknown")}
          defaultValue={run?.level ?? ""}
          options={levels.map((level) => ({ value: level, label: t(`level.${level}`) }))}
        />
        <SelectField
          name="type"
          label={t("admin.run.type")}
          defaultValue={run?.run_type}
          options={runTypes.map((type) => ({ value: type, label: t(`runType.${type}`) }))}
        />
        <CheckField name="women" label={t("admin.run.womenOnly")} defaultChecked={run?.women_only} />
        <CheckField name="active" label={t("admin.run.active")} hint={t("admin.run.activeHint")} defaultChecked={run?.active ?? true} />
        <Submit look="main" className="w-full">
          {t("admin.save")}
        </Submit>
      </ActionForm>
    </AdminPage>
  );
}

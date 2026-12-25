import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { AdminPage, adminMetadata } from "@/components/admin/admin-page";
import { SelectField, Submit } from "@/components/fields";
import { WeeklyRunFields } from "@/components/weekly-run-fields";
import { getTranslate } from "@/i18n/server";
import { saveWeeklyRun } from "@/lib/actions/admin";
import { requireAdmin } from "@/lib/auth";
import { getWeeklyRun } from "@/lib/data/admin";
import { listClubs } from "@/lib/data/places";
import { isId } from "@/lib/data/query";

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
        <WeeklyRunFields run={run} />
        <Submit look="main" className="w-full">
          {t("admin.save")}
        </Submit>
      </ActionForm>
    </AdminPage>
  );
}

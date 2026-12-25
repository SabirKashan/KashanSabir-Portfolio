import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { adminMetadata } from "@/components/admin/admin-page";
import { Submit } from "@/components/fields";
import { ManagePage } from "@/components/manage-page";
import { WeeklyRunFields } from "@/components/weekly-run-fields";
import { getTranslate } from "@/i18n/server";
import { saveClubRun } from "@/lib/actions/clubs";
import { getWeeklyRun } from "@/lib/data/admin";
import { requireLeader } from "@/lib/data/club-claims";
import { isId } from "@/lib/data/query";

export const generateMetadata = adminMetadata("club.weeklyRuns");

export default async function ClubRunPage({ params }: PageProps<"/[locale]/clubs/[slug]/manage/runs/[id]">) {
  const { slug, id } = await params;
  const club = await requireLeader(slug);
  const [t, run] = await Promise.all([getTranslate(), isId(id) ? getWeeklyRun(id) : null]);
  if (id !== "new" && run?.club_id !== club.id) notFound();
  return (
    <ManagePage club={club} path={`/runs/${id}`} title={t(run ? "admin.run.editTitle" : "admin.run.addTitle")}>
      {run && <p className="mb-5">{t("admin.run.text")}</p>}
      <ActionForm action={saveClubRun.bind(null, t.locale, { id: club.id, slug: club.slug }, run?.id ?? null)} className="space-y-5">
        <WeeklyRunFields run={run} />
        <Submit look="main" className="w-full">
          {t("admin.save")}
        </Submit>
      </ActionForm>
    </ManagePage>
  );
}

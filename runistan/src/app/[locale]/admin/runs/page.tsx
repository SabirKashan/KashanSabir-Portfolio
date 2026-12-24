import { AdminPage, adminMetadata } from "@/components/admin/admin-page";
import { AppLink } from "@/components/link";
import { Name } from "@/components/text";
import { getTranslate } from "@/i18n/server";
import { requireAdmin } from "@/lib/auth";
import { listWeeklyRuns } from "@/lib/data/admin";
import { formatTime, weekdayName } from "@/lib/format";
import { dayOf, fromPakistan } from "@/lib/time";

export const generateMetadata = adminMetadata("admin.runs");

export default async function AdminRunsPage() {
  await requireAdmin();
  const [t, runs] = await Promise.all([getTranslate(), listWeeklyRuns()]);
  const today = dayOf(new Date());
  return (
    <AdminPage title={t("admin.runs")} path="/runs">
      <AppLink href="/admin/runs/new" className="button button-main mb-5">
        {t("admin.run.addTitle")}
      </AppLink>
      <ul className="divide-y divide-line rounded-card border border-line bg-card">
        {runs.map((run) => (
          <li key={run.id}>
            <AppLink href={`/admin/runs/${run.id}`} className="block px-4 py-3 hover:bg-page">
              <span className="flex justify-between gap-4">
                <span className="link">
                  <Name>{run.title}</Name>
                </span>
                {!run.active && <span className="tag">{t("admin.run.stopped")}</span>}
              </span>
              <span className="block text-soft">
                <Name>{run.club.name}</Name>
              </span>
              <span className="block text-soft">
                {`${weekdayName(t, run.weekday)}${t.locale === "ur" ? "، " : ", "}${formatTime(t, fromPakistan(today, run.start_time.slice(0, 5)), run.time_is_approximate)}`}
              </span>
            </AppLink>
          </li>
        ))}
      </ul>
    </AdminPage>
  );
}

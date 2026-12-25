import { AdminPage, adminMetadata } from "@/components/admin/admin-page";
import { AppLink } from "@/components/link";
import { Empty, Name } from "@/components/text";
import { getTranslate } from "@/i18n/server";
import { requireAdmin } from "@/lib/auth";
import { listSeasons } from "@/lib/data/league";

export const generateMetadata = adminMetadata("nav.league");

export default async function AdminLeaguePage() {
  await requireAdmin();
  const [t, seasons] = await Promise.all([getTranslate(), listSeasons()]);
  return (
    <AdminPage title={t("nav.league")} path="/league">
      <AppLink href="/admin/league/new" className="button button-main mb-5 w-full">
        {t("admin.season.add")}
      </AppLink>
      {seasons.length === 0 ? (
        <Empty>{t("league.none")}</Empty>
      ) : (
        <ul className="panel divide-y divide-line">
          {seasons.map((season) => (
            <li key={season.id}>
              <AppLink href={`/admin/league/${season.slug}`} className="flex min-h-14 items-center px-4 hover:bg-page">
                <span className="link">
                  <Name>{season.name}</Name>
                </span>
              </AppLink>
            </li>
          ))}
        </ul>
      )}
    </AdminPage>
  );
}

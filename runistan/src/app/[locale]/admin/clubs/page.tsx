import { AdminPage, adminMetadata } from "@/components/admin/admin-page";
import { AppLink } from "@/components/link";
import { Name } from "@/components/text";
import { getTranslate } from "@/i18n/server";
import { requireAdmin } from "@/lib/auth";
import { cityName, listCities, listClubs } from "@/lib/data/places";

export const generateMetadata = adminMetadata("admin.clubs");

export default async function AdminClubsPage() {
  await requireAdmin();
  const [t, clubs, cities] = await Promise.all([getTranslate(), listClubs(), listCities()]);
  return (
    <AdminPage title={t("admin.clubs")} path="/clubs">
      <AppLink href="/admin/clubs/new" className="button button-main mb-5">
        {t("admin.club.addTitle")}
      </AppLink>
      <ul className="divide-y divide-line rounded-card border border-line bg-card">
        {clubs.map((club) => (
          <li key={club.id}>
            <AppLink href={`/admin/clubs/${club.slug}`} className="block px-4 py-3 hover:bg-page">
              <span className="flex justify-between gap-4">
                <span className="link">
                  <Name>{club.name}</Name>
                </span>
                {!club.verified && <span className="tag shrink-0 self-start">{t("clubs.notVerified")}</span>}
              </span>
              <span className="block text-soft">{cityName(t.locale, cities.find(({ id }) => id === club.city_id)!)}</span>
            </AppLink>
          </li>
        ))}
      </ul>
    </AdminPage>
  );
}

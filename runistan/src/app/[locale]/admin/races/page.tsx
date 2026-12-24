import { AdminPage, adminMetadata } from "@/components/admin/admin-page";
import { AppLink } from "@/components/link";
import { Section } from "@/components/page";
import { Name } from "@/components/text";
import { getTranslate } from "@/i18n/server";
import { requireAdmin } from "@/lib/auth";
import { listRaces, type Race } from "@/lib/data/races";
import { formatRaceDate } from "@/lib/format";
import { splitRaces } from "@/lib/races";
import { dayOf } from "@/lib/time";

export const generateMetadata = adminMetadata("admin.races");

export default async function AdminRacesPage({ searchParams }: PageProps<"/[locale]/admin/races">) {
  await requireAdmin();
  const [t, params, races] = await Promise.all([getTranslate(), searchParams, listRaces()]);
  const { upcoming, past } = splitRaces(races, dayOf(new Date()));
  return (
    <AdminPage title={t("admin.races")} path="/races" message={params.deleted ? t("admin.race.deleted") : null}>
      <AppLink href="/admin/races/new" className="button button-main mb-5">
        {t("admin.race.addTitle")}
      </AppLink>
      <Races races={upcoming} />
      {past.length > 0 && (
        <Section title={t("races.past")}>
          <Races races={past} />
        </Section>
      )}
    </AdminPage>
  );
}

async function Races({ races }: { races: Race[] }) {
  const t = await getTranslate();
  return (
    <ul className="divide-y divide-line rounded-card border border-line bg-card">
      {races.map((race) => (
        <li key={race.id}>
          <AppLink href={`/admin/races/${race.slug}`} className="block px-4 py-3 hover:bg-page">
            <span className="link">
              <Name>{race.name}</Name>
            </span>
            <span className="block text-soft">{formatRaceDate(t, race)}</span>
          </AppLink>
        </li>
      ))}
    </ul>
  );
}

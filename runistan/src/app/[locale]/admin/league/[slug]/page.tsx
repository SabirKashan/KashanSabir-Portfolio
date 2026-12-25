import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { AdminPage, adminMetadata } from "@/components/admin/admin-page";
import { CheckField, Submit, TextField } from "@/components/fields";
import { Name } from "@/components/text";
import { getTranslate } from "@/i18n/server";
import { saveSeason } from "@/lib/actions/league";
import { requireAdmin } from "@/lib/auth";
import { getSeason } from "@/lib/data/league";
import { listRaces } from "@/lib/data/races";

export const generateMetadata = adminMetadata("nav.league");

export default async function EditSeasonPage({ params, searchParams }: PageProps<"/[locale]/admin/league/[slug]">) {
  await requireAdmin();
  const [{ slug }, search] = await Promise.all([params, searchParams]);
  const isNew = slug === "new";
  const [t, season, races] = await Promise.all([getTranslate(), isNew ? null : getSeason(slug), listRaces()]);
  if (!isNew && !season) notFound();
  const chosen = new Set(season?.races.map(({ race }) => race.id));
  return (
    <AdminPage
      title={t(season ? "admin.season.edit" : "admin.season.add")}
      path={`/league/${slug}`}
      back={{ href: "/admin/league", label: t("nav.league") }}
      message={search.saved ? t("admin.saved") : null}
    >
      <ActionForm action={saveSeason.bind(null, t.locale, season && { id: season.id, slug: season.slug })} className="space-y-5">
        <TextField name="name" label={t("admin.race.name")} defaultValue={season?.name} maxLength={80} dir="auto" />
        <CheckField name="open" label={t("admin.season.open")} defaultChecked={season?.open ?? true} />
        <fieldset>
          <legend className="mb-1 font-semibold">{t("league.races")}</legend>
          {races.map((race) => (
            <label key={race.id} className="flex min-h-12 items-center gap-3">
              <input type="checkbox" name="race" value={race.id} defaultChecked={chosen.has(race.id)} className="size-6 shrink-0 accent-ink" />
              <span>
                <Name>{race.name}</Name>
              </span>
            </label>
          ))}
        </fieldset>
        <Submit look="main" className="w-full">
          {t("admin.save")}
        </Submit>
      </ActionForm>
    </AdminPage>
  );
}

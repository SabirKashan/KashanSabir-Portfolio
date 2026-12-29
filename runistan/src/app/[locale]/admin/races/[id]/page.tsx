import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { AdminPage, adminMetadata } from "@/components/admin/admin-page";
import { CheckField, PlaceField, Submit, TextField } from "@/components/fields";
import { AppLink } from "@/components/link";
import { Section } from "@/components/page";
import { Words } from "@/components/text";
import { getTranslate } from "@/i18n/server";
import { deleteRace, saveRace } from "@/lib/actions/admin";
import { requireAdmin } from "@/lib/auth";
import { listCities } from "@/lib/data/places";
import { getSuggestion } from "@/lib/data/race-suggestions";
import { getRace, type Race } from "@/lib/data/races";
import { formatDay } from "@/lib/format";
import { one } from "@/lib/search-params";
import { dayOf } from "@/lib/time";

export const generateMetadata = adminMetadata("admin.races");

/** Empty rows at the end of the table, for new distances. */
const EMPTY_ROWS = 3;

/** /admin/races/new adds a race, and /admin/races/lahore-marathon-2027 edits one. */
export default async function AdminRacePage({ params, searchParams }: PageProps<"/[locale]/admin/races/[id]">) {
  await requireAdmin();
  const [{ id: slug }, search] = await Promise.all([params, searchParams]);
  const [t, race, cities] = await Promise.all([getTranslate(), slug === "new" ? null : getRace(slug), listCities()]);
  if (!race && slug !== "new") notFound();
  // A race that someone told us about fills in the form. The admin checks it and adds the rest.
  const told = race ? null : await getSuggestion(one(search.from) ?? "");

  return (
    <AdminPage
      title={t(race ? "admin.race.editTitle" : "admin.race.addTitle")}
      path={`/races/${slug}`}
      back={{ href: "/admin/races", label: t("admin.races") }}
      message={search.saved ? t("admin.saved") : null}
    >
      <ActionForm action={saveRace.bind(null, t.locale, race && { id: race.id, slug: race.slug })} className="space-y-5">
        {told && <input type="hidden" name="suggestion" value={told.id} />}
        {told?.about && <Words className="panel p-4">{told.about}</Words>}
        <TextField name="name" label={t("admin.race.name")} defaultValue={(race ?? told)?.name} maxLength={120} dir="auto" />
        <TextField
          name="slug"
          label={t("admin.race.slug")}
          hint={t("admin.race.slugHint")}
          defaultValue={race?.slug}
          maxLength={80}
          optional
          dir="ltr"
        />
        <TextField name="organiser" label={t("admin.race.organiser")} defaultValue={race?.organiser} maxLength={120} dir="auto" />
        <PlaceField name="city" label={t("admin.race.city")} city={cities.find(({ id }) => id === (race ?? told)?.city.id)} />
        <TextField type="date" name="date" label={t("admin.race.date")} defaultValue={(race ?? told)?.race_date ?? undefined} />
        <CheckField
          name="confirmed"
          label={t("admin.race.confirmed")}
          hint={t("admin.race.confirmedHint")}
          defaultChecked={race?.date_confirmed ?? true}
        />
        <TextField
          name="venue"
          label={t("admin.race.venue")}
          hint={t("admin.race.venueHint")}
          defaultValue={race?.venue ?? told?.village ?? ""}
          maxLength={160}
          optional
          dir="auto"
        />
        <TextField type="url" name="signup_url" label={t("admin.race.signUp")} defaultValue={race?.signup_url ?? ""} optional dir="ltr" />
        <TextField type="url" name="source_url" label={t("admin.race.source")} defaultValue={race?.source_url ?? told?.link ?? ""} optional dir="ltr" />

        <div>
          <h2 className="mt-8 text-2xl">{t("admin.race.distances")}</h2>
          <p className="mt-1 text-soft">{t("admin.race.distancesHint")}</p>
        </div>
        {[...(race?.distances ?? []), ...Array.from({ length: EMPTY_ROWS }, () => null)].map((distance, i) => (
          <DistanceFields key={distance?.id ?? `new-${i}`} index={i} distance={distance} />
        ))}

        <div className="border-t border-line pt-4">
          {race && (
            <p className="text-soft">{t("races.lastChecked", { date: formatDay(t, dayOf(new Date(race.last_checked_at)), "plain") })}</p>
          )}
          {race && <CheckField name="checked" label={t("admin.race.checked")} />}
          <Submit look="main" className="mt-3 w-full">
            {t("admin.save")}
          </Submit>
        </div>
      </ActionForm>

      {race && (
        <>
          <AppLink href={`/races/${race.slug}`} className="link link-row mt-4">
            {t("admin.see")}
          </AppLink>
          <Section title={t("admin.race.delete")}>
            <ActionForm action={deleteRace.bind(null, t.locale, race.id)} className="space-y-3">
              <CheckField name="sure" label={t("admin.race.deleteConfirm")} required />
              <Submit look="bad">{t("admin.race.delete")}</Submit>
            </ActionForm>
          </Section>
        </>
      )}
    </AdminPage>
  );
}

async function DistanceFields({ index, distance }: { index: number; distance: Race["distances"][number] | null }) {
  const t = await getTranslate();
  const name = (field: string) => `distance.${index}.${field}`;
  return (
    <fieldset className="space-y-3 rounded-card border border-line bg-card p-4">
      {distance && <input type="hidden" name={name("id")} value={distance.id} />}
      <TextField
        name={name("label")}
        label={t("admin.race.label", { number: String(index + 1) })}
        hint={t("admin.race.labelHint")}
        defaultValue={distance?.label}
        maxLength={60}
        optional={!distance}
        dir="auto"
      />
      <TextField name={name("km")} label={t("admin.race.km")} defaultValue={distance?.km ?? ""} inputMode="decimal" optional dir="ltr" />
      <div className="grid grid-cols-2 items-end gap-3">
        <TextField name={name("feeMin")} label={t("admin.race.feeMin")} defaultValue={distance?.fee_min_pkr ?? ""} inputMode="numeric" optional dir="ltr" />
        <TextField name={name("feeMax")} label={t("admin.race.feeMax")} defaultValue={distance?.fee_max_pkr ?? ""} inputMode="numeric" optional dir="ltr" />
      </div>
      <TextField name={name("note")} label={t("admin.race.note")} defaultValue={distance?.note ?? ""} maxLength={160} optional dir="auto" />
      <div className="flex flex-wrap gap-x-8">
        <CheckField name={name("kids")} label={t("admin.race.kids")} defaultChecked={distance?.is_kids} />
        {distance && <CheckField name={name("remove")} label={t("admin.race.remove")} />}
      </div>
    </fieldset>
  );
}

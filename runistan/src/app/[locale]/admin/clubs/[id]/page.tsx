import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { AdminPage, adminMetadata } from "@/components/admin/admin-page";
import { CheckField, SelectField, Submit, TextArea, TextField } from "@/components/fields";
import { AppLink } from "@/components/link";
import { getTranslate } from "@/i18n/server";
import { saveClub } from "@/lib/actions/admin";
import { requireAdmin } from "@/lib/auth";
import { cityName, getClub, listCities } from "@/lib/data/places";

export const generateMetadata = adminMetadata("admin.clubs");

export default async function AdminClubPage({ params, searchParams }: PageProps<"/[locale]/admin/clubs/[id]">) {
  await requireAdmin();
  const [{ id: slug }, search] = await Promise.all([params, searchParams]);
  const [t, club, cities] = await Promise.all([getTranslate(), slug === "new" ? null : getClub(slug), listCities()]);
  if (!club && slug !== "new") notFound();

  return (
    <AdminPage
      title={t(club ? "admin.club.editTitle" : "admin.club.addTitle")}
      path={`/clubs/${slug}`}
      back={{ href: "/admin/clubs", label: t("admin.clubs") }}
      message={search.saved ? t("admin.saved") : null}
    >
      <ActionForm action={saveClub.bind(null, t.locale, club && { id: club.id, slug: club.slug })} className="space-y-5">
        <TextField name="name" label={t("admin.club.name")} defaultValue={club?.name} maxLength={80} dir="auto" />
        <TextField
          name="slug"
          label={t("admin.club.slug")}
          hint={t("admin.race.slugHint")}
          defaultValue={club?.slug}
          maxLength={80}
          optional
          dir="ltr"
        />
        <SelectField
          name="city"
          label={t("admin.club.city")}
          defaultValue={club?.city_id}
          options={cities.map((city) => ({ value: city.id, label: cityName(t.locale, city) }))}
        />
        <TextArea name="about" label={t("admin.club.about")} defaultValue={club?.about ?? ""} maxLength={1000} optional dir="auto" />
        <TextField type="url" name="website" label={t("admin.club.website")} defaultValue={club?.website ?? ""} optional dir="ltr" />
        <TextField type="url" name="instagram" label={t("admin.club.instagram")} defaultValue={club?.instagram ?? ""} optional dir="ltr" />
        <TextField type="url" name="strava" label={t("admin.club.strava")} defaultValue={club?.strava_club ?? ""} optional dir="ltr" />
        <CheckField name="verified" label={t("admin.club.verified")} defaultChecked={club?.verified} />
        <CheckField name="women" label={t("admin.club.womenOnly")} defaultChecked={club?.women_only} />
        <Submit look="main" className="w-full">
          {t("admin.save")}
        </Submit>
      </ActionForm>
      {club && (
        <AppLink href={`/clubs/${club.slug}`} className="link link-row mt-4">
          {t("admin.see")}
        </AppLink>
      )}
    </AdminPage>
  );
}

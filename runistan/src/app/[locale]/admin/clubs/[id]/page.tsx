import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { AdminPage, adminMetadata } from "@/components/admin/admin-page";
import { ClubFields } from "@/components/club-fields";
import { CheckField, Submit, TextField } from "@/components/fields";
import { AppLink } from "@/components/link";
import { getTranslate } from "@/i18n/server";
import { saveClub } from "@/lib/actions/admin";
import { requireAdmin } from "@/lib/auth";
import { getClub, listCities } from "@/lib/data/places";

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
        <ClubFields club={club} cities={cities} />
        <CheckField name="verified" label={t("admin.club.verified")} defaultChecked={club?.verified} />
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

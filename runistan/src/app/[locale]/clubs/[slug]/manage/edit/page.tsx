import { ActionForm } from "@/components/action-form";
import { adminMetadata } from "@/components/admin/admin-page";
import { ClubFields } from "@/components/club-fields";
import { Submit, TextField } from "@/components/fields";
import { ManagePage } from "@/components/manage-page";
import { getTranslate } from "@/i18n/server";
import { saveMyClub } from "@/lib/actions/clubs";
import { requireLeader } from "@/lib/data/club-claims";
import { listCities } from "@/lib/data/places";

export const generateMetadata = adminMetadata("manage.edit");

export default async function EditClubPage({ params }: PageProps<"/[locale]/clubs/[slug]/manage/edit">) {
  const { slug } = await params;
  const club = await requireLeader(slug);
  const [t, cities] = await Promise.all([getTranslate(), listCities()]);
  return (
    <ManagePage club={club} path="/edit" title={t("manage.edit")}>
      <ActionForm action={saveMyClub.bind(null, t.locale, club.id)} className="space-y-5">
        {club.status === "approved" ? (
          <p>{t("manage.nameFixed")}</p>
        ) : (
          <TextField name="name" label={t("register.name")} defaultValue={club.name} maxLength={80} dir="auto" />
        )}
        <ClubFields club={club} cities={cities} />
        <p className="text-soft">{t("register.noPhone")}</p>
        <Submit look="main" className="w-full">
          {t("admin.save")}
        </Submit>
      </ActionForm>
    </ManagePage>
  );
}

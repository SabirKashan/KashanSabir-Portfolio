import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { AdminPage, adminMetadata } from "@/components/admin/admin-page";
import { CheckField, PhotoField, SelectField, Submit, TextArea, TextField } from "@/components/fields";
import { AppLink } from "@/components/link";
import { Section } from "@/components/page";
import { getTranslate } from "@/i18n/server";
import { drawPrizes, saveChallenge } from "@/lib/actions/challenges";
import { requireAdmin } from "@/lib/auth";
import { getChallenge, getReportToken, goalTypes } from "@/lib/data/challenges";
import { cityName, listCities } from "@/lib/data/places";

export const generateMetadata = adminMetadata("nav.challenges");

export default async function EditChallengePage({ params, searchParams }: PageProps<"/[locale]/admin/challenges/[slug]">) {
  await requireAdmin();
  const [{ slug }, search] = await Promise.all([params, searchParams]);
  const isNew = slug === "new";
  const [t, challenge, cities] = await Promise.all([getTranslate(), isNew ? null : getChallenge(slug), listCities()]);
  if (!isNew && !challenge) notFound();
  const report = challenge && (await getReportToken(challenge.id));

  return (
    <AdminPage
      title={t(challenge ? "admin.challenge.edit" : "admin.challenge.add")}
      path={`/challenges/${slug}`}
      back={{ href: "/admin/challenges", label: t("nav.challenges") }}
      message={search.saved ? t("admin.saved") : null}
    >
      <ActionForm action={saveChallenge.bind(null, t.locale, challenge && { id: challenge.id, slug: challenge.slug })} className="space-y-5">
        <TextField name="name" label={t("admin.race.name")} defaultValue={challenge?.name} maxLength={80} dir="auto" />
        <TextField name="slug" label={t("admin.race.slug")} hint={t("admin.race.slugHint")} defaultValue={challenge?.slug} maxLength={80} optional dir="ltr" />
        <TextField name="brand" label={t("admin.challenge.brand")} defaultValue={challenge?.brand} maxLength={60} dir="auto" />
        <PhotoField name="logo" label={t("admin.challenge.logo")} hint={t("admin.challenge.logoHint")} optional />
        <TextField type="color" name="colour" label={t("admin.challenge.colour")} defaultValue={challenge?.colour ?? "#0b1f4b"} />
        <SelectField
          name="city"
          label={t("admin.race.city")}
          empty={t("challenge.everywhere")}
          defaultValue={challenge?.city_id ?? ""}
          options={cities.map((city) => ({ value: city.id, label: cityName(t.locale, city) }))}
        />
        <TextField type="date" name="from" label={t("admin.challenge.from")} defaultValue={challenge?.starts_on} />
        <TextField type="date" name="to" label={t("admin.challenge.to")} defaultValue={challenge?.ends_on} />
        <SelectField
          name="goal"
          label={t("challenge.goalLabel")}
          defaultValue={challenge?.goal_type}
          options={goalTypes.map((value) => ({ value, label: t(`admin.challenge.goal.${value}`) }))}
        />
        <TextField name="value" label={t("admin.challenge.value")} defaultValue={challenge?.goal_value} inputMode="decimal" dir="ltr" maxLength={8} />
        <TextArea name="rules" label={t("challenge.rules")} defaultValue={challenge?.rules ?? ""} maxLength={2000} optional dir="auto" />
        <TextArea name="prizes" label={t("challenge.prizes")} defaultValue={challenge?.prizes ?? ""} maxLength={1000} optional dir="auto" />
        <TextField
          name="winners"
          label={t("admin.challenge.winners")}
          hint={t("admin.challenge.winnersHint")}
          defaultValue={challenge?.prize_count ?? 0}
          inputMode="numeric"
          dir="ltr"
          maxLength={3}
        />
        <CheckField name="published" label={t("admin.challenge.published")} hint={t("admin.challenge.draft")} defaultChecked={challenge?.published ?? false} />
        <Submit look="main" className="w-full">
          {t("admin.save")}
        </Submit>
      </ActionForm>

      {challenge && (
        <>
          <ul className="mt-4">
            <li>
              <AppLink href={`/challenges/${challenge.slug}`} className="link link-row">
                {t("admin.see")}
              </AppLink>
            </li>
            <li>
              <AppLink href={`/report/${report}`} className="link link-row">
                {t("admin.challenge.report")}
              </AppLink>
            </li>
          </ul>
          <p className="text-soft">{t("admin.challenge.reportNote")}</p>
          {challenge.prize_count > 0 && (
            <Section title={t("admin.challenge.draw")}>
              <p className="mb-3">{t(challenge.drawn_at ? "admin.challenge.drawn" : "admin.challenge.drawNote")}</p>
              {!challenge.drawn_at && (
                <ActionForm action={drawPrizes.bind(null, t.locale, challenge.id)} className="space-y-3">
                  <CheckField name="sure" label={t("admin.challenge.drawSure")} required />
                  <Submit>{t("admin.challenge.draw")}</Submit>
                </ActionForm>
              )}
            </Section>
          )}
        </>
      )}
    </AdminPage>
  );
}

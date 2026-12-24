import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { CheckField, RadioField, SelectField, Submit, TextField } from "@/components/fields";
import { AppLink } from "@/components/link";
import { Page, PageTitle, Section } from "@/components/page";
import { site } from "@/config/site";
import { getTranslate } from "@/i18n/server";
import { deleteAccount, saveSettings, signOut } from "@/lib/actions/account";
import { getMyProfile, requireUser } from "@/lib/auth";
import { cityName, listCities, listClubs } from "@/lib/data/places";
import { safePath } from "@/lib/links";
import { pageMetadata } from "@/lib/metadata";
import { one, pathWith } from "@/lib/search-params";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslate();
  return pageMetadata(t, { path: "/settings", title: t("settings.title"), description: t("signIn.privacy"), image: "home", index: false });
}

export default async function SettingsPage({ searchParams }: PageProps<"/[locale]/settings">) {
  const [t, params, user] = await Promise.all([getTranslate(), searchParams, requireUser("/settings")]);
  const [profile, cities, clubs] = await Promise.all([getMyProfile(), listCities(), listClubs()]);
  if (!profile) throw new Error("This account has no profile.");

  // Set after the first sign-in: the page to go on to once the name is saved.
  const next = params.next ? safePath(one(params.next), "/me") : null;

  return (
    <Page nav="me" path={pathWith("/settings", { next })}>
      <PageTitle note={next && t("settings.welcome")}>{t("settings.title")}</PageTitle>

      <ActionForm action={saveSettings.bind(null, t.locale, next)} className="space-y-5">
        <TextField
          name="name"
          label={t("settings.name")}
          hint={t("settings.nameHint")}
          defaultValue={profile.display_name ?? user.googleName ?? ""}
          maxLength={60}
          autoComplete="name"
          dir="auto"
        />
        <TextField
          name="handle"
          label={t("settings.handle")}
          hint={t("settings.handleHint", { url: `${new URL(site.url).host}/r/${profile.handle}` })}
          defaultValue={profile.handle}
          minLength={3}
          maxLength={30}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          autoComplete="off"
          dir="ltr"
        />
        <SelectField
          name="city"
          label={t("settings.city")}
          empty={t("settings.noCity")}
          defaultValue={profile.city_id ?? ""}
          options={cities.map((city) => ({ value: city.id, label: cityName(t.locale, city) }))}
        />
        <SelectField
          name="club"
          label={t("settings.club")}
          empty={t("settings.noClub")}
          defaultValue={profile.club_id ?? ""}
          options={clubs.map((club) => ({ value: club.id, label: club.name }))}
        />
        <RadioField
          name="adult"
          label={t("settings.adult")}
          hint={t("settings.adultHint")}
          defaultValue={profile.is_adult === null ? undefined : profile.is_adult ? "yes" : "no"}
          options={[
            { value: "yes", label: t("settings.yes") },
            { value: "no", label: t("settings.no") },
          ]}
        />
        <RadioField
          name="visibility"
          label={t("settings.visibility")}
          hint={t("settings.visibilityHint")}
          defaultValue={profile.is_public ? "everyone" : "me"}
          options={[
            { value: "me", label: t("settings.onlyMe") },
            { value: "everyone", label: t("settings.everyone") },
          ]}
        />
        <Submit look="main" className="w-full">
          {t("settings.save")}
        </Submit>
      </ActionForm>

      <div className="mt-2 flex flex-wrap gap-x-6">
        <AppLink href={`/r/${profile.handle}`} className="link link-row">
          {t("settings.seePage")}
        </AppLink>
        {profile.role === "admin" && (
          <AppLink href="/admin" className="link link-row">
            {t("nav.admin")}
          </AppLink>
        )}
      </div>

      <Section title={t("settings.dataTitle")}>
        <p className="mb-3">{t("settings.downloadHint")}</p>
        <a href="/my-data" download className="button">
          {t("settings.download")}
        </a>
      </Section>

      <Section title={t("settings.signOut")}>
        {user.email && <p className="mb-3 [overflow-wrap:anywhere]">{t("settings.signedInAs", { email: user.email })}</p>}
        <form action={signOut.bind(null, t.locale)}>
          <Submit>{t("settings.signOut")}</Submit>
        </form>
      </Section>

      <Section title={t("settings.deleteTitle")}>
        <p className="mb-3">{t("settings.deleteText")}</p>
        <details>
          <summary className="button button-bad">{t("settings.delete")}</summary>
          <ActionForm action={deleteAccount.bind(null, t.locale)} className="mt-3 space-y-3">
            <CheckField name="sure" label={t("settings.deleteConfirm")} required />
            <Submit look="bad">{t("settings.delete")}</Submit>
          </ActionForm>
        </details>
      </Section>
    </Page>
  );
}

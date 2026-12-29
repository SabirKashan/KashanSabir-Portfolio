import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { ClubFields } from "@/components/club-fields";
import { Submit, TextField } from "@/components/fields";
import { AppLink } from "@/components/link";
import { NumberedSteps, Page, PageTitle } from "@/components/page";
import { getTranslate } from "@/i18n/server";
import { registerClub } from "@/lib/actions/clubs";
import { getUser } from "@/lib/auth";
import { listCities } from "@/lib/data/places";
import { pageMetadata } from "@/lib/metadata";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslate();
  return pageMetadata(t, { path: "/clubs/new", title: t("register.title"), description: t("register.text"), image: "clubs" });
}

export default async function RegisterClubPage() {
  const [t, user, cities] = await Promise.all([getTranslate(), getUser(), listCities()]);
  return (
    <Page nav="clubs" path="/clubs/new">
      <PageTitle note={t("register.text")}>{t("register.title")}</PageTitle>
      <NumberedSteps steps={(["one", "two", "three"] as const).map((step) => t(`register.steps.${step}`))} />
      {user ? (
        <ActionForm action={registerClub.bind(null, t.locale)} className="space-y-5">
          <TextField name="name" label={t("register.name")} maxLength={80} dir="auto" />
          <ClubFields club={null} cities={cities} />
          <p className="text-soft">{t("register.noPhone")}</p>
          <Submit look="main" className="w-full">
            {t("register.send")}
          </Submit>
        </ActionForm>
      ) : (
        <AppLink href="/sign-in?next=%2Fclubs%2Fnew" className="button button-main w-full">
          {t("register.signIn")}
        </AppLink>
      )}
      <AppLink href="/clubs" className="link link-row mt-4">
        {t("register.claimInstead")}
      </AppLink>
    </Page>
  );
}

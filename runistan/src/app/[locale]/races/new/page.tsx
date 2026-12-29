import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { PlaceField, Submit, TextArea, TextField } from "@/components/fields";
import { AppLink } from "@/components/link";
import { NumberedSteps, Page, PageTitle, Section } from "@/components/page";
import { Name } from "@/components/text";
import { getTranslate } from "@/i18n/server";
import { suggestRace } from "@/lib/actions/races";
import { getUser } from "@/lib/auth";
import { listMySuggestions } from "@/lib/data/race-suggestions";
import { pageMetadata } from "@/lib/metadata";
import { dayOf } from "@/lib/time";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslate();
  return pageMetadata(t, { path: "/races/new", title: t("addRace.title"), description: t("addRace.text"), image: "races" });
}

export default async function AddRacePage() {
  const [t, user] = await Promise.all([getTranslate(), getUser()]);
  const mine = user ? await listMySuggestions(user.id) : [];
  return (
    <Page nav="races" path="/races/new">
      <PageTitle note={t("addRace.text")}>{t("addRace.title")}</PageTitle>
      <NumberedSteps steps={(["one", "two", "three"] as const).map((step) => t(`addRace.steps.${step}`))} />
      {user ? (
        <ActionForm action={suggestRace.bind(null, t.locale)} className="space-y-5">
          <TextField name="name" label={t("addRace.name")} maxLength={120} dir="auto" />
          <PlaceField name="city" label={t("place.town")} hint={t("place.townHint")} />
          <TextField name="village" label={t("place.village")} hint={t("place.villageHint")} maxLength={60} optional dir="auto" />
          <TextField type="date" name="date" label={t("races.date")} hint={t("addRace.dateHint")} min={dayOf(new Date())} optional />
          <TextField type="url" name="link" label={t("addRace.link")} hint={t("addRace.linkHint")} optional dir="ltr" />
          <TextArea name="about" label={t("addRace.about")} hint={t("addRace.aboutHint")} maxLength={500} optional dir="auto" />
          <p className="text-soft">{t("addRace.noPhone")}</p>
          <Submit look="main" className="w-full">
            {t("addRace.send")}
          </Submit>
        </ActionForm>
      ) : (
        <AppLink href="/sign-in?next=%2Fraces%2Fnew" className="button button-main w-full">
          {t("register.signIn")}
        </AppLink>
      )}
      {mine.length > 0 && (
        <Section title={t("addRace.mine")}>
          <ul className="panel divide-y divide-line">
            {mine.map((race) => (
              <li key={race.id} className="flex items-center justify-between gap-4 px-4 py-3">
                <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">
                  <Name>{race.name}</Name>
                </span>
                <span className="tag flex-none">{t(`addRace.status.${race.status as "pending" | "approved" | "rejected"}`)}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </Page>
  );
}

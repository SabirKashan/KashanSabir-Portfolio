import type { Metadata } from "next";
import { Page, PageTitle, Section } from "@/components/page";
import { site } from "@/config/site";
import { getTranslate } from "@/i18n/server";
import { pageMetadata } from "@/lib/metadata";
import { canRead } from "@/lib/pictures/reader";

const parts = ["keep", "never", "see", "challenge", "reader", "partners", "cookies", "yours"] as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslate();
  return pageMetadata(t, { path: "/privacy", title: t("nav.privacy"), description: t("privacy.intro"), image: "home" });
}

export default async function PrivacyPage() {
  const t = await getTranslate();
  return (
    <Page path="/privacy">
      <PageTitle note={t("privacy.intro")}>{t("nav.privacy")}</PageTitle>
      {parts.filter((part) => part !== "reader" || canRead()).map((part) => (
        <Section key={part} title={t(`privacy.${part}Title`)}>
          <p>{t(`privacy.${part}`)}</p>
        </Section>
      ))}
      {site.contactEmail && (
        <Section title={t("nav.contact")}>
          <a href={`mailto:${site.contactEmail}`} className="link link-row">
            {site.contactEmail}
          </a>
        </Section>
      )}
    </Page>
  );
}

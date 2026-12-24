import { AppLink } from "@/components/link";
import { Page, PageTitle } from "@/components/page";
import { getTranslate } from "@/i18n/server";

export default async function NotFound() {
  const t = await getTranslate();
  return (
    <Page path="/">
      <PageTitle>{t("notFound.title")}</PageTitle>
      <p className="mb-5">{t("notFound.text")}</p>
      <AppLink href="/" className="button button-main">
        {t("notFound.home")}
      </AppLink>
    </Page>
  );
}

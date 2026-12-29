import type { Metadata, Viewport } from "next";
import { ErrorTextsProvider } from "@/components/error-texts";
import { site } from "@/config/site";
import { directionOf } from "@/i18n/config";
import { getTranslate } from "@/i18n/server";
import { fontVariables } from "../fonts";
import "../globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslate();
  const name = t.locale === "ur" ? site.nameUr : site.name;
  return {
    metadataBase: new URL(site.url),
    title: { default: `${name}: ${t("meta.title")}`, template: `%s | ${name}` },
    description: t("meta.description"),
    appleWebApp: { title: name, statusBarStyle: "black" },
    // Phones turn a bib number or a finish time into a phone link without this.
    formatDetection: { telephone: false, date: false, address: false, email: false },
  };
}

export const viewport: Viewport = { themeColor: "#0b1f4b" };

export default async function RootLayout({ children }: LayoutProps<"/[locale]">) {
  const t = await getTranslate();
  const errorTexts = { title: t("error.title"), text: t("error.text"), again: t("error.again") };
  return (
    <html lang={t.locale} dir={directionOf(t.locale)} className={fontVariables}>
      <body>
        <ErrorTextsProvider texts={errorTexts}>{children}</ErrorTextsProvider>
      </body>
    </html>
  );
}

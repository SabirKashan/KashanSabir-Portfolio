import "server-only";
import type { Metadata } from "next";
import { site } from "@/config/site";
import { localePath } from "@/i18n/config";
import type { Translate } from "@/i18n/translate";

interface PageInfo {
  path: string;
  title: string;
  description: string;
  /** The kind of preview image and what it is about, such as "race/lahore-marathon-2027". */
  image: string;
  /** Pages about one person or one search stay out of Google. */
  index?: boolean;
}

/** The title, the link in the other language, and the preview for WhatsApp and Google. */
export function pageMetadata(t: Translate, { path, title, description, image, index = true }: PageInfo): Metadata {
  return {
    title,
    description,
    alternates: {
      canonical: localePath(t.locale, path),
      languages: { en: localePath("en", path), ur: localePath("ur", path), "x-default": localePath("en", path) },
    },
    openGraph: {
      type: "website",
      siteName: t.locale === "ur" ? site.nameUr : site.name,
      locale: t.locale === "ur" ? "ur_PK" : "en_PK",
      url: localePath(t.locale, path),
      title,
      description,
      images: [{ url: `/og/${t.locale}/${image}`, width: 1200, height: 630, type: "image/png", alt: title }],
    },
    twitter: { card: "summary_large_image" },
    ...(index ? {} : { robots: { index: false, follow: false } }),
  };
}

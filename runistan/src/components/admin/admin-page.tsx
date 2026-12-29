import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppLink } from "@/components/link";
import { Page, PageTitle } from "@/components/page";
import { Notice } from "@/components/text";
import { getTranslate } from "@/i18n/server";
import type { MessageKey } from "@/i18n/translate";

/** The title of an admin page. These pages stay out of Google. */
export const adminMetadata = (title: MessageKey) => async (): Promise<Metadata> => {
  const t = await getTranslate();
  return { title: t(title), robots: { index: false, follow: false } };
};

interface AdminPageProps {
  title: string;
  /** The address after /admin. */
  path: string;
  back?: { href: string; label: string };
  /** A message after a change on another page. */
  message?: string | null;
  children: ReactNode;
}

/** The frame of an admin page. Every page calls requireAdmin() itself, before it reads anything. */
export async function AdminPage({ title, path, back, message, children }: AdminPageProps) {
  const t = await getTranslate();
  const up = back ?? { href: "/admin", label: t("admin.back") };
  return (
    <Page nav="me" path={`/admin${path}`}>
      <PageTitle
        more={
          path !== "" && (
            <AppLink href={up.href} className="link link-row">
              {up.label}
            </AppLink>
          )
        }
      >
        {title}
      </PageTitle>
      {message && (
        <div className="mb-5" role="status">
          <Notice tone="good">{message}</Notice>
        </div>
      )}
      {children}
    </Page>
  );
}

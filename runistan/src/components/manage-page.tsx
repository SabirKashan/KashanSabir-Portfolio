import type { ReactNode } from "react";
import { getTranslate } from "@/i18n/server";
import type { Club } from "@/lib/data/places";
import { AppLink } from "./link";
import { Page, PageTitle } from "./page";
import { Name, Notice } from "./text";

interface ManagePageProps {
  club: Club;
  /** The address after /manage. */
  path: string;
  title: string;
  note?: string;
  message?: string | null;
  children: ReactNode;
}

/** The frame of the pages where a leader manages a club. Every page calls requireLeader() itself. */
export async function ManagePage({ club, path, title, note, message, children }: ManagePageProps) {
  const t = await getTranslate();
  const back = path === "" ? `/clubs/${club.slug}` : `/clubs/${club.slug}/manage`;
  return (
    <Page nav="clubs" path={`/clubs/${club.slug}/manage${path}`}>
      <PageTitle
        note={note ?? (path === "" ? t("manage.title") : undefined)}
        more={
          <AppLink href={back} className="link link-row">
            {t(path === "" ? "manage.seePage" : "manage.back")}
          </AppLink>
        }
      >
        <Name>{title}</Name>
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

import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { adminMetadata } from "@/components/admin/admin-page";
import { Submit } from "@/components/fields";
import { AppLink } from "@/components/link";
import { Page, PageTitle } from "@/components/page";
import { Name } from "@/components/text";
import { getTranslate } from "@/i18n/server";
import { checkIn } from "@/lib/actions/clubs";
import { getUser } from "@/lib/auth";
import { getRun } from "@/lib/data/runs";
import { one } from "@/lib/search-params";

export const generateMetadata = adminMetadata("attend.title");

/** Where the QR code of the club leader leads. */
export default async function HerePage({ params, searchParams }: PageProps<"/[locale]/runs/[id]/here">) {
  const [{ id }, search] = await Promise.all([params, searchParams]);
  const [t, run, user] = await Promise.all([getTranslate(), getRun(id), getUser()]);
  if (!run) notFound();
  const path = `/runs/${id}/here`;
  return (
    <Page nav="runs" path={path}>
      <PageTitle note={t("attend.text")}>{t("attend.title")}</PageTitle>
      <div className="bib">
        <h2 className="text-3xl">
          <Name>{run.title}</Name>
        </h2>
        <p className="text-soft">
          <Name>{run.club_name}</Name>
        </p>
        <div className="bib-strip">
          {user ? (
            <ActionForm action={checkIn.bind(null, t.locale, id, one(search.c) ?? "")}>
              <Submit look="main" className="w-full">
                {t("attend.here")}
              </Submit>
            </ActionForm>
          ) : (
            <>
              <p className="mb-3">{t("attend.signIn")}</p>
              <AppLink href={`/sign-in?next=${encodeURIComponent(`/runs/${id}`)}`} className="button button-main w-full">
                {t("signIn.title")}
              </AppLink>
            </>
          )}
        </div>
      </div>
    </Page>
  );
}

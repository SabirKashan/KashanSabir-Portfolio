import { notFound } from "next/navigation";
import { adminMetadata } from "@/components/admin/admin-page";
import { AppLink } from "@/components/link";
import { Page, PageTitle, Section } from "@/components/page";
import { QrCode } from "@/components/qr-code";
import { Empty, Name } from "@/components/text";
import { getTranslate } from "@/i18n/server";
import { getRun } from "@/lib/data/runs";
import { getAttendanceCode, listAttendance } from "@/lib/data/attendance";
import { formatTime } from "@/lib/format";

export const generateMetadata = adminMetadata("attend.codeTitle");

/** The leader holds this page up, and everyone scans it. The code changes every 30 seconds. */
export default async function QrPage({ params }: PageProps<"/[locale]/runs/[id]/qr">) {
  const { id } = await params;
  const [t, run] = await Promise.all([getTranslate(), getRun(id)]);
  if (!run?.can_manage) notFound();
  const [code, people] = await Promise.all([getAttendanceCode(id), listAttendance(id)]);
  return (
    <Page nav="runs" path={`/runs/${id}/qr`}>
      <PageTitle note={t("attend.codeText")}>{t("attend.codeTitle")}</PageTitle>
      <h2 className="mb-3 text-2xl">
        <Name>{run.title}</Name>
      </h2>
      {code ? <QrCode src={`/qr/${id}`} alt={t("attend.codeAlt")} /> : <Empty>{t("attend.closed")}</Empty>}
      <Section title={t("attend.people", { count: people.length })}>
        {people.length > 0 ? (
          <ul className="panel divide-y divide-line">
            {people.map((person, i) => (
              <li key={i} className="flex min-h-12 items-center justify-between gap-4 px-4">
                <span>
                  <Name>{person.display_name ?? t("run.someone")}</Name>
                </span>
                <span className="text-soft">{formatTime(t, new Date(person.created_at))}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-soft">{t("attend.nobody")}</p>
        )}
      </Section>
      <AppLink href={`/runs/${id}/qr`} className="link link-row">
        {t("attend.reload")}
      </AppLink>
    </Page>
  );
}

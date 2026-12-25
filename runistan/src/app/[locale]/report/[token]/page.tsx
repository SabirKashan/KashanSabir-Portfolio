import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Page, PageTitle } from "@/components/page";
import { Name } from "@/components/text";
import { getTranslate } from "@/i18n/server";
import { formatNumber } from "@/i18n/translate";
import { getReport } from "@/lib/data/challenges";
import { formatDay } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslate();
  // The address is the key to this page, so it is not sent on to other websites.
  return { title: t("report.title"), robots: { index: false, follow: false }, referrer: "no-referrer" };
}

/** What the brand gets: numbers only. No names, phones or emails. */
export default async function ReportPage({ params }: PageProps<"/[locale]/report/[token]">) {
  const { token } = await params;
  const [t, report] = await Promise.all([getTranslate(), getReport(token)]);
  if (!report) notFound();
  const numbers = [
    { label: t("report.joined"), value: report.people_joined },
    { label: t("report.active"), value: report.people_active },
    { label: t("report.km"), value: Number(report.total_km) },
    { label: t("report.finishers"), value: report.finishers },
  ];
  return (
    <Page path={`/report/${token}`}>
      <PageTitle note={t("challenge.dates", { from: formatDay(t, report.starts_on, "short"), to: formatDay(t, report.ends_on, "plain") })}>
        <Name>{report.name}</Name>
      </PageTitle>
      <p className="mb-4 text-lg font-semibold">
        <Name>{report.brand}</Name>
      </p>
      <dl className="grid grid-cols-2 gap-3">
        {numbers.map(({ label, value }) => (
          <div key={label} className="panel flex flex-col-reverse justify-end p-4">
            <dt className="text-soft">{label}</dt>
            <dd className="font-number text-5xl leading-none font-bold">{formatNumber(value)}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-soft">{t("report.note")}</p>
    </Page>
  );
}

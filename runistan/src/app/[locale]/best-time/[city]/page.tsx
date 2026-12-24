import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BestTimeAdvice, BestTimeStrip, HourList, StripLegend } from "@/components/best-time";
import { AppLink, OutLink } from "@/components/link";
import { Page, Section } from "@/components/page";
import { WhatsAppButton } from "@/components/share";
import { bestTime } from "@/config/running";
import { getTranslate } from "@/i18n/server";
import type { Translate } from "@/i18n/translate";
import { cityName, listCities } from "@/lib/data/places";
import { getBestTime } from "@/lib/forecast";
import { formatDay, formatTime } from "@/lib/format";
import { pageMetadata } from "@/lib/metadata";
import { dayOf } from "@/lib/time";

async function getCity(slug: string) {
  return (await listCities()).find((city) => city.slug === slug) ?? notFound();
}

export async function generateMetadata({ params }: PageProps<"/[locale]/best-time/[city]">): Promise<Metadata> {
  const { city: slug } = await params;
  const [t, city] = await Promise.all([getTranslate(), getCity(slug)]);
  const name = cityName(t.locale, city);
  return pageMetadata(t, {
    path: `/best-time/${slug}`,
    title: t("bestTime.title", { city: name }),
    description: t("bestTime.description", { city: name }),
    image: `best-time/${slug}`,
  });
}

export default async function BestTimePage({ params }: PageProps<"/[locale]/best-time/[city]">) {
  const { city: slug } = await params;
  const now = new Date();
  const [t, city, cities] = await Promise.all([getTranslate(), getCity(slug), listCities()]);
  const plan = await getBestTime(city, now);
  const path = `/best-time/${slug}`;
  const name = cityName(t.locale, city);

  return (
    <Page path={path}>
      <h1 className="text-3xl">{t("bestTime.title", { city: name })}</h1>

      <article className="bib mt-5">
        <BestTimeAdvice plan={plan} now={now} />
        {plan.fetchedAt === null && <p className="mt-2">{t("bestTime.noDataText")}</p>}
        <div className="bib-strip">
          <h2 className="mb-3 text-xl">{t("bestTime.stripTitle")}</h2>
          <BestTimeStrip plan={plan} now={now} />
          {plan.hours.length > 0 && <StripLegend plan={plan} />}
        </div>
      </article>

      <p className="mt-4 font-semibold">{t("bestTime.disclaimer")}</p>
      <div className="mt-1 text-sm text-soft">
        {plan.fetchedAt && <p>{updatedText(t, plan.fetchedAt, now)}</p>}
        <p>{t("bestTime.prayerNote")}</p>
        <p className="flex flex-wrap gap-x-6">
          <OutLink href="https://open-meteo.com/" className="link link-row">
            {t("bestTime.credit")}
          </OutLink>
          <OutLink href="https://atmosphere.copernicus.eu/" className="link link-row">
            {t("bestTime.airCredit")}
          </OutLink>
        </p>
      </div>

      <div className="mt-2 flex flex-wrap gap-3">
        <AppLink href="/runs" className="button button-main">
          {t("bestTime.seeRuns")}
        </AppLink>
        <WhatsAppButton path={path} text={t("bestTime.shareText", { city: name })} />
      </div>

      <Section title={t(plan.hours.length > 0 ? "bestTime.listTitle" : "bestTime.prayerTitle")}>
        <HourList plan={plan} />
      </Section>

      <Section title={t("bestTime.howTitle")}>
        <p>{t("bestTime.how")}</p>
      </Section>

      <Section title={t("bestTime.cities")}>
        <ul className="flex flex-wrap gap-x-6">
          {cities
            .filter((other) => other.slug !== slug)
            .map((other) => (
              <li key={other.id}>
                <AppLink href={`/best-time/${other.slug}`} className="link link-row">
                  {cityName(t.locale, other)}
                </AppLink>
              </li>
            ))}
        </ul>
      </Section>
    </Page>
  );
}

/** Says when the data came in. After a while without new data it says so. */
function updatedText(t: Translate, fetchedAt: Date, now: Date): string {
  const time = formatTime(t, fetchedAt);
  const isOld = now.getTime() - fetchedAt.getTime() > 2 * bestTime.cacheMinutes * 60 * 1000;
  return isOld ? t("bestTime.updatedOld", { time, date: formatDay(t, dayOf(fetchedAt)) }) : t("bestTime.updated", { time });
}

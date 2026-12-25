import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MoonIcon, SunIcon } from "@/components/icons";
import { AppLink } from "@/components/link";
import { Page, PageTitle, Section } from "@/components/page";
import { WhatsAppButton } from "@/components/share";
import { Big, Notice } from "@/components/text";
import { ramadan } from "@/config/running";
import { getTranslate } from "@/i18n/server";
import { cityName, listCities } from "@/lib/data/places";
import { clockParts, formatDay, formatTime } from "@/lib/format";
import { pageMetadata } from "@/lib/metadata";
import { ramadanPlan } from "@/lib/ramadan";
import { dayOf } from "@/lib/time";

async function getCity(slug: string) {
  return (await listCities()).find((city) => city.slug === slug) ?? notFound();
}

export async function generateMetadata({ params }: PageProps<"/[locale]/ramadan/[city]">): Promise<Metadata> {
  const { city: slug } = await params;
  const [t, city] = await Promise.all([getTranslate(), getCity(slug)]);
  const name = cityName(t.locale, city);
  return pageMetadata(t, {
    path: `/ramadan/${slug}`,
    title: t("ramadan.title", { city: name }),
    description: t("ramadan.description", { city: name }),
    image: `ramadan/${slug}`,
  });
}

export default async function RamadanPage({ params }: PageProps<"/[locale]/ramadan/[city]">) {
  const { city: slug } = await params;
  const [t, city, cities] = await Promise.all([getTranslate(), getCity(slug), listCities()]);
  const today = dayOf(new Date());
  const plan = ramadanPlan(city);
  const isOver = today > plan[plan.length - 1].day;
  const day = plan.find((one) => one.day === today) ?? plan[0];
  const name = cityName(t.locale, city);
  const path = `/ramadan/${slug}`;
  const clocks = [
    { label: t("ramadan.sehri"), at: day.sehriEnds, icon: <SunIcon /> },
    { label: t("ramadan.iftar"), at: day.iftar, icon: <MoonIcon /> },
  ];

  return (
    <Page path={path}>
      <PageTitle note={t("ramadan.description", { city: name })}>{t("ramadan.title", { city: name })}</PageTitle>
      {isOver && (
        <div className="mb-5">
          <Notice>{t("ramadan.over")}</Notice>
        </div>
      )}
      <article className="bib">
        <p className="bib-band justify-between">
          <span>{t("ramadan.fast", { number: day.number })}</span>
          <span>{formatDay(t, day.day, "short")}</span>
        </p>
        <dl className="grid grid-cols-2 gap-4">
          {clocks.map(({ label, at, icon }) => (
            <div key={label}>
              <dt className="flex items-center gap-2 font-semibold text-soft">
                {icon}
                {label}
              </dt>
              <dd className="font-number text-5xl leading-tight font-bold rtl:text-4xl rtl:leading-loose">
                <Big text={formatTime(t, at)} number={clockParts(t, at).time} />
              </dd>
            </div>
          ))}
        </dl>
        <p className="bib-strip font-semibold">
          {day.run
            ? t(`ramadan.${day.run.when}`, { from: formatTime(t, day.run.from), to: formatTime(t, day.run.to) })
            : t("ramadan.rest")}
        </p>
      </article>
      <p className="mt-4 font-semibold">{t("ramadan.moon", { date: formatDay(t, ramadan.firstDay, "plain") })}</p>
      <p className="mt-2">{t("ramadan.health")}</p>

      <Section title={t("ramadan.plan")}>
        <p className="mb-3">{t("ramadan.planNote")}</p>
        <ol className="panel divide-y divide-line">
          {plan.map((one) => (
            <li key={one.day} className={`px-4 py-3 ${one.day === today ? "bg-page" : ""}`}>
              <p className="flex flex-wrap justify-between gap-x-4 font-semibold">
                <span>{`${one.number}. ${formatDay(t, one.day)}`}</span>
              </p>
              <p className="text-soft">{t("ramadan.times", { sehri: formatTime(t, one.sehriEnds), iftar: formatTime(t, one.iftar) })}</p>
              {one.run && (
                <p className="mt-1 border-s-4 border-ink ps-3 font-semibold">
                  {t(`ramadan.${one.run.when}`, { from: formatTime(t, one.run.from), to: formatTime(t, one.run.to) })}
                </p>
              )}
            </li>
          ))}
        </ol>
      </Section>

      <Section title={t("ramadan.tips")}>
        <ul className="list-disc space-y-2 ps-5">
          {(["easy", "drink", "stop", "taraweeh"] as const).map((tip) => (
            <li key={tip}>{t(`ramadan.tip.${tip}`)}</li>
          ))}
        </ul>
        <p className="mt-4 text-sm text-soft">{t("bestTime.prayerNote")}</p>
        <div className="mt-4">
          <WhatsAppButton path={path} text={t("ramadan.title", { city: name })} />
        </div>
      </Section>

      <Section title={t("bestTime.cities")}>
        <ul className="flex flex-wrap gap-x-6">
          {cities
            .filter((other) => other.slug !== slug)
            .map((other) => (
              <li key={other.id}>
                <AppLink href={`/ramadan/${other.slug}`} className="link link-row">
                  {cityName(t.locale, other)}
                </AppLink>
              </li>
            ))}
        </ul>
      </Section>
    </Page>
  );
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppLink, OutLink } from "@/components/link";
import { BackField, Page, Section } from "@/components/page";
import { RaceDate, RaceDay } from "@/components/race-card";
import { RaceResults } from "@/components/race-results";
import { Reviews } from "@/components/reviews";
import { WhatsAppButton } from "@/components/share";
import { StructuredData } from "@/components/structured-data";
import { Fact, Facts, Name } from "@/components/text";
import { site } from "@/config/site";
import { localePath } from "@/i18n/config";
import { getTranslate } from "@/i18n/server";
import { cityName } from "@/lib/data/places";
import { getRace, listLoadedResults, type Race } from "@/lib/data/races";
import { formatDay, formatFee, formatRaceDate } from "@/lib/format";
import { googleCalendarLink } from "@/lib/links";
import { pageMetadata } from "@/lib/metadata";
import { planDistances } from "@/lib/pacing";
import { feeOf, isPast } from "@/lib/races";
import { one, pageNumber, pathWith } from "@/lib/search-params";
import { raceData } from "@/lib/structured-data";
import { dayOf } from "@/lib/time";

export async function generateMetadata({ params }: PageProps<"/[locale]/races/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const [t, race] = await Promise.all([getTranslate(), getRace(slug)]);
  if (!race) notFound();
  return pageMetadata(t, {
    path: `/races/${slug}`,
    title: race.name,
    description: [
      formatRaceDate(t, race),
      cityName(t.locale, race.city),
      ...race.distances.map((distance) => t.data(distance.label)),
    ].join(t.locale === "ur" ? "، " : ", "),
    image: `race/${slug}`,
  });
}

export default async function RacePage({ params, searchParams }: PageProps<"/[locale]/races/[slug]">) {
  const [{ slug }, search] = await Promise.all([params, searchParams]);
  const [t, race, loaded] = await Promise.all([getTranslate(), getRace(slug), listLoadedResults()]);
  if (!race) notFound();

  const today = dayOf(new Date());
  const past = isPast(race, today);
  const path = `/races/${slug}`;
  const city = cityName(t.locale, race.city);
  const finishers = new Map(loaded.filter(({ race_id }) => race_id === race.id).map((row) => [row.race_distance_id, row.finishers]));
  const distance = race.distances.find(({ id }) => id === one(search.distance) && finishers.has(id));

  return (
    <Page nav="races" path={pathWith(path, { distance: distance?.id, page: one(search.page) })}>
      <StructuredData data={raceData(race, site.url + localePath(t.locale, path))} />
      <BackField city={race.city.slug}>
        <AppLink href="/races" className="link link-row">
          {t("races.backToAll")}
        </AppLink>
      </BackField>

      <article className="bib">
        <RaceDay race={race} today={today} />
        <RaceDate race={race} />
        <h1 className="mt-4 text-3xl">
          <Name>{race.name}</Name>
        </h1>
        <p>{city}</p>
        {!past && race.signup_url && (
          <div className="bib-strip">
            <OutLink href={race.signup_url} className="button button-main w-full">
              {t("races.signUp")}
            </OutLink>
            <p className="mt-2 text-sm text-soft">{t("races.signUpNote")}</p>
          </div>
        )}
        {!past && planDistances(race.distances).length > 0 && (
          <AppLink href={`${path}/plan`} className="button mt-3 w-full">
            {t("plan.open")}
          </AppLink>
        )}
      </article>

      <Section title={t("races.distances")}>
        <Distances race={race} />
      </Section>

      <Section title={t("races.place")}>
        <Facts>
          <Fact term={t("races.date")}>{formatRaceDate(t, race)}</Fact>
          <Fact term={t("races.venue")}>{race.venue ? <Name>{race.venue}</Name> : t("races.venueLater")}</Fact>
          <Fact term={t("races.city")}>{city}</Fact>
          <Fact term={t("races.organiser")}>
            <Name>{race.organiser}</Name>
          </Fact>
        </Facts>
        <p className="mt-3 text-sm text-soft">
          {t("races.lastChecked", { date: formatDay(t, dayOf(new Date(race.last_checked_at)), "plain") })}
        </p>
        {race.source_url && (
          <OutLink href={race.source_url} className="link link-row">
            {t("races.source")}
          </OutLink>
        )}
        <div className="mt-3 flex flex-wrap items-start gap-3">
          <WhatsAppButton path={path} text={t("races.shareText", { race: race.name, date: formatRaceDate(t, race), city })} />
          {race.date_confirmed && !past && <AddToCalendar race={race} city={city} path={path} />}
        </div>
      </Section>

      <RaceResults race={race} finishers={finishers} distanceId={distance?.id} pageNumber={pageNumber(search.page)} />
      <Reviews race={race} path={path} />
    </Page>
  );
}

async function Distances({ race }: { race: Race }) {
  const t = await getTranslate();
  return (
    <table className="w-full border-y border-line">
      <thead className="sr-only">
        <tr>
          <th scope="col">{t("races.distance")}</th>
          <th scope="col">{t("races.fee")}</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {race.distances.map((distance) => (
          <tr key={distance.id}>
            <th scope="row" className="py-3 pe-3 text-start align-top font-semibold">
              <Name>{t.data(distance.label)}</Name>
              {distance.note && (
                <p className="text-sm font-normal text-soft">
                  <Name>{t.data(distance.note)}</Name>
                </p>
              )}
            </th>
            <td className="py-3 text-end align-top">{formatFee(t, feeOf(distance))}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Two ways to save the date. No scripts: a <details> opens and closes on its own. */
async function AddToCalendar({ race, city, path }: { race: Race; city: string; path: string }) {
  const t = await getTranslate();
  const event = {
    id: race.id,
    title: race.name,
    day: race.race_date,
    place: race.venue ? `${race.venue}, ${city}` : city,
    url: site.url + localePath(t.locale, path),
  };
  return (
    <details>
      <summary className="button">{t("share.calendar")}</summary>
      <ul className="mt-1">
        <li>
          <OutLink href={googleCalendarLink(event)} className="link link-row">
            {t("share.google")}
          </OutLink>
        </li>
        <li>
          <a href={`/calendar/${race.slug}.ics`} className="link link-row">
            {t("share.file")}
          </a>
        </li>
      </ul>
    </details>
  );
}

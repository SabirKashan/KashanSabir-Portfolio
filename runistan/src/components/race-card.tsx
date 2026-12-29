import type { ReactNode } from "react";
import { getTranslate } from "@/i18n/server";
import { cityName } from "@/lib/data/places";
import type { Race } from "@/lib/data/races";
import { formatCardDate, formatFee, monthName, weekdayName } from "@/lib/format";
import { groupOf } from "@/lib/distances";
import { daysToGo, isPast, lowestFee } from "@/lib/races";
import { partsOf, weekdayOf, type Day } from "@/lib/time";
import { AppLink } from "./link";
import { Skyline } from "./skyline";
import { Big, Name } from "./text";

/** The date is the largest thing on the bib of a race. Without a confirmed date it is the month. */
export async function RaceDate({ race }: { race: Pick<Race, "race_date" | "date_confirmed"> }) {
  const t = await getTranslate();
  const { year, month, date } = partsOf(race.race_date);
  if (!race.date_confirmed) {
    return (
      <time dateTime={race.race_date.slice(0, 7)} className="bib-number bib-month block">
        <Big text={t("date.monthYear", { month: monthName(t, month), year: String(year) })} number={monthName(t, month)} />
      </time>
    );
  }
  return (
    <time dateTime={race.race_date} className="bib-number block">
      <Big text={formatCardDate(t, race.race_date)} number={String(date)} />
    </time>
  );
}

/** Sunday, and how long it still takes. */
export async function RaceDay({ race, today }: { race: Race; today: Day }) {
  const t = await getTranslate();
  const days = daysToGo(race, today);
  return (
    <p className="bib-band justify-between">
      <span>
        {race.date_confirmed ? weekdayName(t, weekdayOf(race.race_date)) : t("races.notConfirmed")}
      </span>
      {days !== null && <span>{days === 0 ? t("countdown.today") : t("countdown.days", { count: days })}</span>}
      {isPast(race, today) && <span>{t("races.over")}</span>}
    </p>
  );
}

/** Short names for the common distances, and the organiser's own name for the rest, such as "14K". */
async function DistanceTags({ race }: { race: Race }) {
  const t = await getTranslate();
  const names = race.distances.map((distance) => {
    const group = groupOf(distance);
    return group === "other" || group === "longer" ? t.data(distance.label) : t(`distanceShort.${group}`);
  });
  return (
    <ul className="mt-2 flex flex-wrap gap-1.5">
      {[...new Set(names)].map((name) => (
        <li key={name} className="tag">
          {name}
        </li>
      ))}
    </ul>
  );
}

interface RaceCardProps {
  race: Race;
  today: Day;
  /** The level of the heading, which depends on the page around the card. */
  heading?: "h2" | "h3";
  /** Goes on the strip at the bottom. */
  children?: ReactNode;
}

export async function RaceCard({ race, today, heading: Heading = "h2", children }: RaceCardProps) {
  const t = await getTranslate();
  return (
    <article className="bib isolate overflow-hidden">
      <Skyline city={race.city.slug} tone="white" className="absolute end-0 bottom-0 -z-10 w-72 max-w-[85%]" />
      <RaceDay race={race} today={today} />
      <RaceDate race={race} />
      <Heading className="mt-3 text-2xl">
        <AppLink href={`/races/${race.slug}`} className="bib-link">
          <Name>{race.name}</Name>
        </AppLink>
      </Heading>
      <p className="text-soft">{cityName(t.locale, race.city)}</p>
      <DistanceTags race={race} />
      <p className="mt-2 font-semibold">{formatFee(t, lowestFee(race.distances))}</p>
      {children && <div className="bib-strip">{children}</div>}
    </article>
  );
}

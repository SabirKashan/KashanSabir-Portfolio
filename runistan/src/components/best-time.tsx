import { bestTime } from "@/config/running";
import { getTranslate } from "@/i18n/server";
import type { BestTimePlan } from "@/lib/best-time";
import { airBand } from "@/lib/best-time/aqi";
import type { RatedHour } from "@/lib/best-time/score";
import { clockParts, formatTime } from "@/lib/format";
import { clockOf, dayOf, nextFullHour } from "@/lib/time";
import { AppLink } from "./link";

const HOUR = 60 * 60 * 1000;

/** The sentence on top, such as "Run at 3 PM. The air is cleanest then." */
export async function BestTimeAdvice({ plan, now }: { plan: BestTimePlan; now: Date }) {
  const t = await getTranslate();
  const { advice } = plan;
  if (advice.kind === "unknown") {
    return <p className="font-number text-3xl leading-tight font-bold rtl:leading-loose">{t("bestTime.noData")}</p>;
  }
  if (advice.kind === "stay_in") {
    return (
      <>
        <p className="font-number text-4xl leading-none font-bold rtl:leading-loose">{t("bestTime.stayIn")}</p>
        <p className="mt-2 text-lg">{t("bestTime.stayInWhy")}</p>
      </>
    );
  }
  const { start, needsCare } = advice.hour;
  const key = dayOf(start) === dayOf(now) ? "bestTime.runAt" : "bestTime.runAtTomorrow";
  return (
    <>
      <p className="font-number text-5xl leading-none font-bold rtl:text-4xl rtl:leading-loose">{t(key, { time: formatTime(t, start) })}</p>
      <p className="mt-2 text-lg">{t(`bestTime.reason.${advice.reason}`)}</p>
      {needsCare && <p className="mt-3 border-s-4 border-bad ps-3 font-semibold">{t("bestTime.care")}</p>}
    </>
  );
}

// Which line a prayer stands on, so that names never cover each other. Asr, Maghrib and Isha are close.
const line = { sunrise: 0, dhuhr: 0, isha: 0, fajr: 1, maghrib: 1, asr: 2 } as const;

const percent = (hours: number) => `${(hours / bestTime.hours) * 100}%`;

/**
 * The next 24 hours at a glance. Screen readers skip it, because the list below it says the same in
 * words.
 */
export async function BestTimeStrip({ plan, now }: { plan: BestTimePlan; now: Date }) {
  const t = await getTranslate();
  const from = nextFullHour(now).getTime();
  const position = (at: Date) => (at.getTime() - from) / HOUR;
  const clock = Array.from({ length: bestTime.hours }, (_, i) => new Date(from + i * HOUR));

  return (
    <div aria-hidden className="text-xs leading-none font-semibold rtl:leading-relaxed">
      <div className="relative h-5 rtl:h-7">
        {clock.map(
          (at, i) =>
            // The last label needs three hours of room.
            clockOf(at).hour % 4 === 0 &&
            i <= bestTime.hours - 3 && (
              <span key={i} className="absolute whitespace-nowrap text-soft" style={{ insetInlineStart: percent(i) }}>
                {t("time.axis", clockParts(t, at))}
              </span>
            ),
        )}
      </div>
      <div className="border-b-2 border-ink">{plan.hours.length > 0 && <Bars plan={plan} position={position} />}</div>
      <PrayerFlags plan={plan} position={position} />
    </div>
  );
}

type Position = (at: Date) => number;

/** One bar for each hour. The height is the score, and the best hour has the darkest bar. */
async function Bars({ plan, position }: { plan: BestTimePlan; position: Position }) {
  const t = await getTranslate();
  const best = plan.advice.kind === "run" ? plan.advice.hour : null;
  const hint = (hour: RatedHour) =>
    [
      formatTime(t, hour.start),
      hour.aqi !== null && t("bestTime.aqi", { aqi: hour.aqi }),
      hour.degrees !== null && t("bestTime.feelsLike", { degrees: hour.degrees }),
    ]
      .filter(Boolean)
      .join(t.locale === "ur" ? "، " : ", ");

  return (
    <div className="relative h-32">
      {nightsOf(plan.hours, position).map(([start, end]) => (
        <div key={start} className="absolute inset-y-0 bg-page" style={{ insetInlineStart: percent(start), width: percent(end - start) }} />
      ))}
      {plan.hours.map((hour) => (
        <div
          key={hour.start.getTime()}
          title={hint(hour)}
          className="absolute inset-y-0 px-px pt-6"
          style={{ insetInlineStart: percent(position(hour.start)), width: percent(1) }}
        >
          <div className="flex h-full flex-col justify-end">
            {hour.score !== null && (
              <div className={`min-h-1 rounded-t-[4px] ${hour === best ? "bg-ink" : "bg-bar"}`} style={{ height: `${Math.max(hour.score, 0)}%` }} />
            )}
            {hour.limits.length > 0 && <LimitMark />}
          </div>
        </div>
      ))}
      {best && (
        <span
          className="absolute -translate-x-1/2 whitespace-nowrap rtl:translate-x-1/2"
          style={{
            insetInlineStart: percent(Math.min(Math.max(position(best.start) + 0.5, 1), bestTime.hours - 1)),
            bottom: `calc((100% - 1.5rem) * ${best.score! / 100} + 0.3rem)`,
          }}
        >
          {t("bestTime.best")}
        </span>
      )}
    </div>
  );
}

/** The dark hours that follow each other, as one block. */
function nightsOf(hours: RatedHour[], position: Position): [start: number, end: number][] {
  const nights: [number, number][] = [];
  for (const hour of hours.filter(({ isDay }) => !isDay)) {
    const start = position(hour.start);
    const last = nights.at(-1);
    if (last?.[1] === start) last[1] = start + 1;
    else nights.push([start, start + 1]);
  }
  return nights;
}

/** The prayer times as flags under the same hours. */
async function PrayerFlags({ plan, position }: { plan: BestTimePlan; position: Position }) {
  const t = await getTranslate();
  const row = t.locale === "ur" ? 3.1 : 2.1;
  return (
    <div className="relative h-28 rtl:h-40">
      {plan.prayers.map(({ name, at }) => (
        <div
          key={at.getTime()}
          className="absolute border-s border-soft"
          style={{ insetInlineStart: percent(position(at)), height: `${line[name] * row + 0.5}rem` }}
        />
      ))}
      {plan.prayers.map(({ name, at }) => (
        // The white background covers the line of another prayer that runs behind this name.
        <p
          key={at.getTime()}
          className="absolute bg-card whitespace-nowrap"
          style={{ insetInlineStart: `min(${percent(position(at))}, 100% - 1.5rem)`, top: `${line[name] * row + 0.6}rem` }}
        >
          <span className="block">{t(`bestTime.prayer.${name}`)}</span>
          <span className="mt-0.5 block font-normal text-soft">{clockParts(t, at).time}</span>
        </p>
      ))}
    </div>
  );
}

function LimitMark() {
  return (
    <svg viewBox="0 0 10 10" className="mx-auto mb-1 w-full max-w-2.5 stroke-bad" strokeWidth="2.5" strokeLinecap="round">
      <path d="M1.5 1.5l7 7M8.5 1.5l-7 7" />
    </svg>
  );
}

/** Explains the marks on the strip. The mark for a hard limit is only explained when the strip has one. */
export async function StripLegend({ plan }: { plan: BestTimePlan }) {
  const t = await getTranslate();
  return (
    <p className="mt-2 text-sm text-soft">
      {t("bestTime.stripHow")} {plan.hours.some(({ isDay }) => !isDay) && t("bestTime.stripNight")}
      {plan.hours.some(({ limits }) => limits.length > 0) && (
        <span className="mt-1 flex items-center gap-2 font-semibold text-ink">
          <span aria-hidden className="w-2.5">
            <LimitMark />
          </span>
          {t("bestTime.stripLimit")}
        </span>
      )}
    </p>
  );
}

/** Every hour in words, with the prayer times between the hours. */
export async function HourList({ plan }: { plan: BestTimePlan }) {
  const t = await getTranslate();
  const best = plan.advice.kind === "run" ? plan.advice.hour : null;
  const rows = [
    ...plan.hours.map((hour) => ({ at: hour.start, hour, prayer: null })),
    ...plan.prayers.map(({ name, at }) => ({ at, hour: null, prayer: name })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());

  return (
    <ol className="overflow-hidden rounded-card border border-line bg-card">
      {rows.map(({ at, hour, prayer }) =>
        prayer ? (
          <li key={`${prayer}${at.getTime()}`} className="flex justify-between gap-4 bg-page px-4 py-2 font-semibold">
            <span>{t(`bestTime.prayer.${prayer}`)}</span>
            <time dateTime={at.toISOString()}>{formatTime(t, at)}</time>
          </li>
        ) : (
          <li key={at.getTime()} className="grid grid-cols-[4.75rem_1fr] gap-x-3 rtl:grid-cols-[6rem_1fr] border-t border-line px-4 py-2.5 first:border-0">
            <time dateTime={at.toISOString()} className="font-number text-2xl leading-tight font-bold rtl:text-lg rtl:leading-loose">
              {formatTime(t, at)}
            </time>
            <div className="min-w-0">
              <HourFacts hour={hour} isBest={hour === best} />
            </div>
          </li>
        ),
      )}
    </ol>
  );
}

async function HourFacts({ hour, isBest }: { hour: RatedHour; isBest: boolean }) {
  const t = await getTranslate();
  return (
    <>
      {hour.limits.map((limit) => (
        <p key={limit} className="font-semibold text-bad">
          {t(limit === "air" ? "bestTime.limitAir" : "bestTime.limitHeat")}
        </p>
      ))}
      {isBest && <p className="font-semibold">{t("bestTime.best")}</p>}
      {hour.aqi === null && hour.degrees === null ? (
        <p className="text-soft">{t("bestTime.noScore")}</p>
      ) : (
        <>
          {hour.aqi !== null && (
            <p>
              {t(`bestTime.band.${airBand(hour.aqi)}`)} <span className="whitespace-nowrap text-soft">{t("bestTime.aqi", { aqi: hour.aqi })}</span>
            </p>
          )}
          <ul className="dots text-soft">
            {hour.degrees !== null && <li>{t("bestTime.feelsLike", { degrees: hour.degrees })}</li>}
            {hour.rainLikely && <li>{t("bestTime.rainChance", { chance: hour.rainChance! })}</li>}
            {!hour.isDay && <li>{t("bestTime.dark")}</li>}
          </ul>
        </>
      )}
    </>
  );
}

/** The small card on Home. */
export async function BestTimeCard({ plan, now, city }: { plan: BestTimePlan; now: Date; city: { slug: string; label: string } }) {
  const t = await getTranslate();
  return (
    <article className="bib">
      <p className="mb-2 font-semibold text-soft">{t("home.bestTimeCity", { city: city.label })}</p>
      <BestTimeAdvice plan={plan} now={now} />
      <div className="bib-strip">
        <AppLink href={`/best-time/${city.slug}`} className="bib-link link">
          {t("home.seeHours")}
        </AppLink>
      </div>
    </article>
  );
}

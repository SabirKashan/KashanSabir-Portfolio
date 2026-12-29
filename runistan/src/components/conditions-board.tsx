import { bestTime } from "@/config/running";
import { getTranslate } from "@/i18n/server";
import { getMyProfile } from "@/lib/auth";
import type { BestTimePlan } from "@/lib/best-time";
import { airBand } from "@/lib/best-time/aqi";
import { cityName, type City } from "@/lib/data/places";
import { getBestTime } from "@/lib/forecast";
import { formatTime } from "@/lib/format";
import { dayOf } from "@/lib/time";
import { AppLink } from "./link";

/** The large cities on one board, below the town of the person who is signed in: the best hour to run, the air right now, and the shape of the next 24 hours. */
export async function ConditionsBoard({ cities, now }: { cities: City[]; now: Date }) {
  const profile = await getMyProfile();
  const mine = cities.find(({ id }) => id === profile?.city_id);
  const shown = [...(mine ? [mine] : []), ...cities.filter((city) => city.featured && city !== mine)];
  const plans = await Promise.all(shown.map((city) => getBestTime(city, now)));
  return (
    <ul className="board divide-y divide-lane">
      {shown.map((city, i) => (
        <li key={city.id}>
          <CityRow city={city} plan={plans[i]} now={now} />
        </li>
      ))}
    </ul>
  );
}

async function CityRow({ city, plan, now }: { city: City; plan: BestTimePlan; now: Date }) {
  const t = await getTranslate();
  const { advice, hours } = plan;
  const best = advice.kind === "run" ? advice.hour : null;
  const next = hours[0];
  const facts = next
    ? [
        next.aqi !== null && t("board.now", { air: `${t(`bestTime.band.${airBand(next.aqi)}`)} ${t("bestTime.aqi", { aqi: next.aqi })}` }),
        next.degrees !== null && t("bestTime.feelsLike", { degrees: next.degrees }),
      ].filter((fact) => fact !== false)
    : [];
  return (
    <AppLink href={`/best-time/${city.slug}`} className="grid grid-cols-[1fr_auto] items-end gap-x-4 gap-y-1 px-4 py-3 hover:bg-far md:grid-cols-[11rem_1fr_13rem] md:items-center">
      <span className="font-number text-2xl leading-tight font-bold rtl:leading-loose">{cityName(t.locale, city)}</span>
      <span className={`font-number text-2xl leading-tight font-bold rtl:text-xl rtl:leading-loose md:order-3 md:text-end ${best ? "text-main" : "text-mist"}`}>
        {best
          ? t(dayOf(best.start) === dayOf(now) ? "board.today" : "board.tomorrow", { time: formatTime(t, best.start) })
          : t(advice.kind === "stay_in" ? "board.stayIn" : "board.noData")}
      </span>
      <span className="col-span-2 flex items-end justify-between gap-4 md:order-2 md:col-span-1">
        <span className="flex flex-col text-sm text-mist md:flex-row md:gap-4">
          {facts.map((fact) => (
            <span key={fact}>{fact}</span>
          ))}
        </span>
        <Shape plan={plan} best={best?.start} />
      </span>
    </AppLink>
  );
}

/** A taller bar is a better hour, as on the page of the city. */
function Shape({ plan, best }: { plan: BestTimePlan; best?: Date }) {
  return (
    <span aria-hidden className="flex h-8 w-32 flex-none items-end gap-px md:w-44">
      {plan.hours.slice(0, bestTime.hours).map(({ start, score }) => (
        <span
          key={start.getTime()}
          className={`flex-1 rounded-t-[1px] ${start === best ? "bg-main" : "bg-near"}`}
          style={{ height: `${Math.max(((score ?? 0) / 100) ** 2 * 100, 6)}%` }}
        />
      ))}
    </span>
  );
}

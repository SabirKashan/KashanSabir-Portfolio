import { notFound } from "next/navigation";
import { bestTimeGroups } from "@/config/running";
import { isLocale } from "@/i18n/config";
import { goalText } from "@/components/challenge-card";
import { createTranslate, formatNumber, type Translate } from "@/i18n/translate";
import { getChallenge } from "@/lib/data/challenges";
import { cityName, getClub, listCities, placeName } from "@/lib/data/places";
import { getProfile, listProfileResults } from "@/lib/data/profiles";
import { getRace } from "@/lib/data/races";
import { getResult } from "@/lib/data/results";
import { getRun } from "@/lib/data/runs";
import { groupOf } from "@/lib/distances";
import { clockParts, formatCardDate, formatDay, formatTime, monthName } from "@/lib/format";
import { drawPreview, type Preview } from "@/lib/pictures/preview";
import { isPast } from "@/lib/races";
import { bestTimes, officialSeconds } from "@/lib/results/best-times";
import { formatDuration } from "@/lib/results/duration";
import { dayOf, partsOf } from "@/lib/time";

type About = (t: Translate, id: string) => Promise<Preview | null>;

/** The words of one line, with a dot between them. */
const dots = (words: (string | null | undefined)[]) => words.filter(Boolean).join(" · ");

/** The pages about one thing. Null becomes "not found", and then there is no picture to show. */
const things: Record<string, { cache: string; about: About }> = {
  race: {
    cache: "public, max-age=3600",
    async about(t, slug) {
      const race = await getRace(slug);
      if (!race) return null;
      const { date, month, year } = partsOf(race.race_date);
      const kind = isPast(race, dayOf(new Date())) ? "races.over" : race.date_confirmed ? "card.raceDay" : "races.notConfirmed";
      const distances = race.distances.map((distance) => {
        const group = groupOf(distance);
        return group === "other" || group === "longer" ? t.data(distance.label) : t(`distanceShort.${group}`);
      });
      return {
        kind: { text: t(kind) },
        number: race.date_confirmed
          ? { text: formatCardDate(t, race.race_date), number: String(date) }
          : { text: t("date.monthYear", { month: monthName(t, month), year: String(year) }), number: monthName(t, month) },
        title: race.name,
        facts: [dots([race.venue === race.city.name ? null : race.venue, cityName(t.locale, race.city)]), dots([...new Set(distances)])],
      };
    },
  },

  run: {
    // A leader can cancel a run at any time, so nobody may keep this picture for long.
    cache: "public, max-age=60",
    async about(t, id) {
      const run = await getRun(id);
      if (!run) return null;
      const start = new Date(run.starts_at);
      const cancelled = run.status === "cancelled";
      return {
        kind: { text: t(cancelled ? "run.cancelledTitle" : run.women_only ? "runs.womenOnly" : "card.weeklyRun"), bad: cancelled },
        number: { text: formatTime(t, start, run.time_is_approximate), number: clockParts(t, start).time },
        title: run.title,
        facts: [dots([formatDay(t, dayOf(start)), run.club_name]), run.women_only ? run.area : (run.meeting_point ?? run.area)],
      };
    },
  },

  club: {
    cache: "public, max-age=3600",
    async about(t, slug) {
      const club = await getClub(slug);
      if (!club) return null;
      const city = (await listCities()).find(({ id }) => id === club.city_id)!;
      return { kind: { text: t("card.runningClub") }, title: club.name, facts: [placeName(t.locale, city, club.village)] };
    },
  },

  result: {
    // A hidden result has to be gone at once, so this picture is never kept.
    cache: "no-store",
    async about(t, id) {
      const result = await getResult(id);
      if (!result) return null;
      const time = formatDuration(officialSeconds(result)!);
      return {
        kind: { text: t("card.finisher") },
        number: { text: time, number: time },
        title: result.name,
        facts: [
          result.race_name,
          dots([
            t.data(result.distance_label),
            result.overall_rank === null ? null : t("results.rank", { rank: result.overall_rank }),
            formatDay(t, result.race_date, "plain"),
          ]),
        ],
      };
    },
  },

  runner: {
    cache: "no-store",
    async about(t, handle) {
      const profile = await getProfile(handle);
      if (!profile?.is_public) return null;
      const results = await listProfileResults(handle);
      const best = bestTimes(results);
      const times = bestTimeGroups.map((group) => {
        const result = best[group];
        return result && `${t(`distanceShort.${group}`)} ${formatDuration(officialSeconds(result)!)}`;
      });
      const finished = t("profile.racesFinished", { count: results.length });
      return {
        kind: { text: t("card.runner") },
        ...(results.length > 0 ? { number: { text: finished, number: String(results.length) } } : {}),
        title: profile.display_name ?? t("profile.noName"),
        facts: [dots(times), profile.club_name ?? ""].filter(Boolean),
      };
    },
  },

  "best-time": {
    cache: "public, max-age=86400",
    async about(t, slug) {
      const city = (await listCities()).find((one) => one.slug === slug);
      if (!city) return null;
      const name = cityName(t.locale, city);
      return { kind: { text: t("card.bestTime") }, title: name, facts: [t("bestTime.description", { city: name })] };
    },
  },
};

things.challenge = {
  cache: "public, max-age=3600",
  async about(t, slug) {
    const challenge = await getChallenge(slug);
    if (!challenge?.published) return null;
    return {
      kind: { text: t("card.challenge") },
      number: { text: goalText(t, challenge), number: formatNumber(challenge.goal_value) },
      title: challenge.name,
      facts: [
        challenge.brand,
        t("challenge.dates", { from: formatDay(t, challenge.starts_on, "short"), to: formatDay(t, challenge.ends_on, "plain") }),
      ],
    };
  },
};

things.ramadan = {
  cache: "public, max-age=86400",
  async about(t, slug) {
    const city = (await listCities()).find((one) => one.slug === slug);
    if (!city) return null;
    const name = cityName(t.locale, city);
    return { kind: { text: t("card.ramadan") }, title: t("ramadan.title", { city: name }), facts: [t("ramadan.description", { city: name })] };
  },
};

const lists: Record<string, (t: Translate) => Preview> = {
  home: (t) => ({ title: t("meta.title"), facts: [t("meta.description")] }),
  about: (t) => ({ title: t("about.title"), facts: [t("about.text")] }),
  races: (t) => ({ title: t("races.title"), facts: [t("races.description")] }),
  runs: (t) => ({ title: t("runs.title"), facts: [t("runs.description")] }),
  clubs: (t) => ({ title: t("clubs.title"), facts: [t("clubs.description")] }),
  challenges: (t) => ({ title: t("nav.challenges"), facts: [t("challenge.description")] }),
  league: (t) => ({ title: t("nav.league"), facts: [t("league.description")] }),
  results: (t) => ({ title: t("results.title"), facts: [t("results.description")] }),
};

/** /og/en/races and /og/ur/race/lahore-marathon-2027: what WhatsApp shows with a link to that page. */
export async function GET(_: Request, { params }: RouteContext<"/og/[locale]/[...about]">) {
  const { locale, about } = await params;
  const [kind, id, ...more] = about;
  if (!isLocale(locale) || more.length > 0) notFound();
  const t = createTranslate(locale);

  const thing = id !== undefined && Object.hasOwn(things, kind) ? things[kind] : null;
  const list = id === undefined && Object.hasOwn(lists, kind) ? lists[kind] : null;
  const preview = thing ? await thing.about(t, id) : (list?.(t) ?? null);
  if (!preview) notFound();
  return new Response(await drawPreview(locale, preview), {
    headers: { "content-type": "image/png", "cache-control": thing?.cache ?? "public, max-age=86400" },
  });
}

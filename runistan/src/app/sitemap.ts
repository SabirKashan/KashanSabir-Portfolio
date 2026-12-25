import type { MetadataRoute } from "next";
import { site } from "@/config/site";
import { localePath } from "@/i18n/config";
import { listCities, listClubs } from "@/lib/data/places";
import { listChallenges } from "@/lib/data/challenges";
import { listRaces } from "@/lib/data/races";

/** Every page for Google, in both languages. Runners, results and single dates of a run are not in it. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [races, clubs, cities, challenges] = await Promise.all([listRaces(), listClubs(), listCities(), listChallenges()]);
  const pages: { path: string; changed?: string }[] = [
    ...["/", "/races", "/runs", "/clubs", "/results", "/challenges", "/league", "/clubs/new", "/privacy"].map((path) => ({ path })),
    ...races.map((race) => ({ path: `/races/${race.slug}`, changed: race.last_checked_at })),
    ...clubs.map((club) => ({ path: `/clubs/${club.slug}` })),
    ...cities.map((city) => ({ path: `/best-time/${city.slug}` })),
    ...cities.map((city) => ({ path: `/ramadan/${city.slug}` })),
    ...challenges.map((challenge) => ({ path: `/challenges/${challenge.slug}` })),
  ];
  const address = (locale: "en" | "ur", path: string) => new URL(localePath(locale, path), site.url).href;
  return pages.flatMap(({ path, changed }) => {
    const languages = { en: address("en", path), ur: address("ur", path) };
    return [languages.en, languages.ur].map((url) => ({ url, lastModified: changed, alternates: { languages } }));
  });
}

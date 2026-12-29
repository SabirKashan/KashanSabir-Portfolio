import "server-only";
import { unstable_cache } from "next/cache";
import { env } from "@/config/env";
import { planNextDay } from "./best-time";
import { createForecastSource, type Forecast, type Place } from "./best-time/forecast";

const HOUR = 60 * 60 * 1000;

/**
 * Keeps one forecast for each town and each hour, for all servers together. The hour is a part of the
 * name, so an old forecast is never mistaken for a new one. Dates are kept as text.
 */
async function share(place: Place, load: () => Promise<Forecast>): Promise<Forecast> {
  const hour = String(Math.floor(Date.now() / HOUR));
  const kept = await unstable_cache(load, ["forecast", place.slug, hour], { revalidate: 2 * 60 * 60 })();
  return {
    fetchedAt: new Date(kept.fetchedAt),
    hours: kept.hours.map((one) => ({ ...one, start: new Date(one.start) })),
  };
}

/** One source for the whole server, so every visitor shares the forecast of the last hour. */
const getForecast = createForecastSource({
  forecastUrl: env.forecastUrl,
  airQualityUrl: env.airQualityUrl,
  apiKey: env.openMeteoKey,
  share: env.keepPages ? share : undefined,
});

export async function getBestTime(place: Place, now: Date) {
  return planNextDay(place, await getForecast(place), now);
}

import "server-only";
import { env } from "@/config/env";
import { planNextDay } from "./best-time";
import { createForecastSource, type Place } from "./best-time/forecast";

/** One source for the whole server, so every visitor shares the forecast of the last hour. */
const getForecast = createForecastSource({
  forecastUrl: env.forecastUrl,
  airQualityUrl: env.airQualityUrl,
  apiKey: env.openMeteoKey,
});

export async function getBestTime(place: Place, now: Date) {
  return planNextDay(place, await getForecast(place), now);
}

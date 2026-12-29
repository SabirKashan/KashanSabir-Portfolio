import { bestTime } from "@/config/running";
import type { ForecastHour } from "./score";

export interface Place {
  slug: string;
  lat: number;
  lng: number;
}

export interface Forecast {
  hours: ForecastHour[];
  fetchedAt: Date;
}

export interface ForecastOptions {
  forecastUrl: string;
  airQualityUrl: string;
  apiKey?: string;
  fetch?: typeof fetch;
  now?: () => Date;
  /** Shares a forecast with the other servers of the app. Without it, each server asks Open-Meteo itself. */
  share?: (place: Place, load: () => Promise<Forecast>) => Promise<Forecast>;
}

/**
 * Gets the forecast from Open-Meteo and keeps it for one hour for each city.
 *
 * When Open-Meteo is down it gives the last forecast it has, and the page says how old it is. When it
 * has none it gives null, and the page still works.
 */
export function createForecastSource(options: ForecastOptions) {
  const now = options.now ?? (() => new Date());
  const kept = new Map<string, Forecast>();
  const running = new Map<string, Promise<Forecast | null>>();
  const failedAt = new Map<string, number>();

  return async function getForecast(place: Place): Promise<Forecast | null> {
    const time = now().getTime();
    const last = kept.get(place.slug) ?? null;
    if (last && time - last.fetchedAt.getTime() < bestTime.cacheMinutes * 60_000) return last;

    const failed = failedAt.get(place.slug);
    if (failed !== undefined && time - failed < bestTime.retryAfterSeconds * 1000) return last;

    // Many people can open the page in the same second. They all wait for one request.
    let request = running.get(place.slug);
    if (!request) {
      const ask = () => load(place, options, now());
      request = (options.share ? options.share(place, ask) : ask())
        .then((forecast) => {
          kept.set(place.slug, forecast);
          failedAt.delete(place.slug);
          return forecast;
        })
        .catch((error: unknown) => {
          console.error(`No forecast for ${place.slug}:`, error instanceof Error ? error.message : error);
          failedAt.set(place.slug, now().getTime());
          return last;
        })
        .finally(() => running.delete(place.slug));
      running.set(place.slug, request);
    }
    return request;
  };
}

async function load(place: Place, options: ForecastOptions, fetchedAt: Date): Promise<Forecast> {
  const [weather, air] = await Promise.all([
    hourly(`${options.forecastUrl}/v1/forecast`, ["apparent_temperature", "precipitation_probability", "is_day"], place, options),
    hourly(`${options.airQualityUrl}/v1/air-quality`, ["pm2_5"], place, options),
  ]);

  const pm25 = new Map(air.time.map((time, i) => [time, air.values.pm2_5[i]]));
  const rain = new Map(weather.time.map((time, i) => [time, weather.values.precipitation_probability[i]]));
  return {
    fetchedAt,
    hours: weather.time.map((time, i) => ({
      start: new Date(time * 1000),
      feelsLike: weather.values.apparent_temperature[i],
      // Open-Meteo gives the rain chance of the hour before. Rain from 3 to 4 PM is in the value of 4 PM.
      rainChance: rain.get(time + 3600) ?? null,
      isDay: weather.values.is_day[i] === 1,
      pm25: pm25.get(time) ?? null,
    })),
  };
}

async function hourly(url: string, fields: string[], place: Place, options: ForecastOptions) {
  const query = new URLSearchParams({
    latitude: String(place.lat),
    longitude: String(place.lng),
    hourly: fields.join(","),
    timeformat: "unixtime",
    timezone: "UTC",
    // Three days, so an old forecast still has hours to show when the next fetch fails.
    forecast_days: "3",
  });
  if (options.apiKey) query.set("apikey", options.apiKey);

  const response = await (options.fetch ?? fetch)(`${url}?${query}`, {
    signal: AbortSignal.timeout(bestTime.timeoutMs),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Open-Meteo answered ${response.status}`);

  const body = (await response.json()) as { hourly?: Record<string, unknown> };
  const time = numbers(body.hourly?.time);
  if (!time?.length || time.includes(null)) throw new Error("Open-Meteo sent no hours");
  const values: Record<string, (number | null)[]> = {};
  for (const field of fields) {
    const list = numbers(body.hourly?.[field]);
    if (list?.length !== time.length) throw new Error(`Open-Meteo sent no ${field}`);
    values[field] = list;
  }
  return { time: time as number[], values };
}

function numbers(value: unknown): (number | null)[] | null {
  if (!Array.isArray(value)) return null;
  return value.map((item) => (typeof item === "number" && Number.isFinite(item) ? item : null));
}

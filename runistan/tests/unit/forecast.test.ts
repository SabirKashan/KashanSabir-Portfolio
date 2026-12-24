import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createForecastSource } from "@/lib/best-time/forecast";
import { planNextDay } from "@/lib/best-time";

const islamabad = { slug: "islamabad", lat: 33.6844, lng: 73.0479 };
const lahore = { slug: "lahore", lat: 31.5204, lng: 74.3587 };
const midnight = Date.parse("2027-01-10T00:00:00Z") / 1000;
const time = Array.from({ length: 72 }, (_, i) => midnight + i * 3600);

const weather = { hourly: { time, apparent_temperature: time.map(() => 14.6), precipitation_probability: time.map(() => 5), is_day: time.map((_, i) => (i % 24 >= 2 && i % 24 < 12 ? 1 : 0)) } };
const air = { hourly: { time, pm2_5: time.map((_, i) => 40 + (i % 24)) } };

let clock: number;
let calls: string[];
let answer: (url: string) => Response | Promise<Response>;
const minutes = (count: number) => (clock += count * 60_000);

const source = () =>
  createForecastSource({
    forecastUrl: "https://weather.example.test",
    airQualityUrl: "https://air.example.test",
    apiKey: "test-key",
    now: () => new Date(clock),
    fetch: (async (url: string) => {
      calls.push(url);
      return answer(url);
    }) as unknown as typeof fetch,
  });

beforeEach(() => {
  clock = Date.parse("2027-01-10T08:20:00Z");
  calls = [];
  answer = (url) => Response.json(url.includes("air-quality") ? air : weather);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("the forecast", () => {
  it("asks for each hour's own values, not for the ready-made us_aqi", async () => {
    await source()(islamabad);
    const [forecastUrl, airUrl] = calls.map((url) => new URL(url));
    expect(forecastUrl.origin + forecastUrl.pathname).toBe("https://weather.example.test/v1/forecast");
    expect(forecastUrl.searchParams.get("hourly")).toBe("apparent_temperature,precipitation_probability,is_day");
    expect(airUrl.origin + airUrl.pathname).toBe("https://air.example.test/v1/air-quality");
    expect(airUrl.searchParams.get("hourly")).toBe("pm2_5");
    expect(airUrl.searchParams.get("apikey")).toBe("test-key");
  });

  it("gives each hour its own rain chance, which Open-Meteo reports at the end of the hour", async () => {
    const rain = time.map((_, i) => (i === 10 ? 70 : 5));
    answer = (url) => Response.json(url.includes("air-quality") ? air : { hourly: { ...weather.hourly, precipitation_probability: rain } });
    const { hours } = (await source()(islamabad))!;
    // The value of 10:00 is about the hour from 9:00 to 10:00.
    expect(hours[9]).toMatchObject({ start: new Date("2027-01-10T09:00:00Z"), rainChance: 70 });
    expect(hours[10].rainChance).toBe(5);
    expect(hours.at(-1)!.rainChance).toBeNull();
  });

  it("is kept for one hour for each city", async () => {
    const get = source();
    await get(islamabad);
    minutes(59);
    await get(islamabad);
    expect(calls).toHaveLength(2); // one weather call and one air call
    await get(lahore);
    expect(calls).toHaveLength(4);
    minutes(1);
    await get(islamabad);
    expect(calls).toHaveLength(6);
  });

  it("makes one request when many people open the page together", async () => {
    const get = source();
    await Promise.all(Array.from({ length: 50 }, () => get(islamabad)));
    expect(calls).toHaveLength(2);
  });

  it("gives the last forecast when Open-Meteo is down, with its real age", async () => {
    const get = source();
    const first = await get(islamabad);
    minutes(90);
    answer = () => new Response("down", { status: 503 });
    const second = await get(islamabad);
    expect(second).toEqual(first);
    expect(planNextDay(islamabad, second, new Date(clock)).fetchedAt).toEqual(first!.fetchedAt);
  });

  it("gives nothing, without an error, when it never worked", async () => {
    for (const broken of [
      () => new Response("down", { status: 503 }),
      () => Promise.reject(new Error("network")),
      () => Response.json({ hourly: { time } }),
      () => Response.json({}),
      () => new Response("<html>not json</html>"),
    ]) {
      answer = broken;
      expect(await source()(islamabad)).toBeNull();
    }
  });

  it("waits a minute after a failure before it tries again", async () => {
    const get = source();
    answer = () => new Response("down", { status: 503 });
    await get(islamabad);
    await get(islamabad);
    expect(calls).toHaveLength(2);
    minutes(1);
    answer = (url) => Response.json(url.includes("air-quality") ? air : weather);
    expect(await get(islamabad)).not.toBeNull();
  });
});

describe("the plan for the next 24 hours", () => {
  it("starts at the next full hour and has 24 hours", async () => {
    const plan = planNextDay(islamabad, await source()(islamabad), new Date(clock));
    expect(plan.hours).toHaveLength(24);
    expect(plan.hours[0].start.toISOString()).toBe("2027-01-10T09:00:00.000Z");
    expect(plan.advice.kind).toBe("run");
  });

  it("still has the prayer times when there is no forecast", () => {
    const plan = planNextDay(islamabad, null, new Date(clock));
    expect(plan).toMatchObject({ hours: [], advice: { kind: "unknown" }, fetchedAt: null });
    expect(plan.prayers.map((prayer) => prayer.name)).toEqual(["asr", "maghrib", "isha", "fajr", "sunrise", "dhuhr"]);
  });
});

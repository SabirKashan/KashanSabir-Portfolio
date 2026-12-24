import { describe, expect, it } from "vitest";
import { advise, rateHour, type ForecastHour } from "@/lib/best-time/score";

const start = Date.parse("2027-01-10T00:00:00Z");
/** A perfect hour: clean air, mild, dry and light. Each test changes only what it is about. */
const hour = (change: Partial<ForecastHour> = {}, index = 0): ForecastHour => ({
  start: new Date(start + index * 3_600_000),
  feelsLike: 18,
  rainChance: 0,
  isDay: true,
  pm25: 5,
  ...change,
});
const score = (change: Partial<ForecastHour>) => rateHour(hour(change)).score;
const day = (...changes: Partial<ForecastHour>[]) => changes.map((change, i) => rateHour(hour(change, i)));

describe("the score of one hour", () => {
  it("starts at 100", () => {
    expect(score({})).toBe(100);
  });

  it("takes points off for air", () => {
    expect(score({ pm25: 9.0 })).toBe(100); // AQI 50
    expect(score({ pm25: 9.1 })).toBe(90); // 51
    expect(score({ pm25: 35.4 })).toBe(90); // 100
    expect(score({ pm25: 35.5 })).toBe(65); // 101
    expect(score({ pm25: 55.4 })).toBe(65); // 150
    expect(score({ pm25: 55.5 })).toBe(40); // 151
    expect(score({ pm25: 125.4 })).toBe(40); // 200
  });

  it("takes points off for heat and cold", () => {
    const expected: [number, number][] = [
      [-3, 90], [4.9, 90], [5, 100], [22.9, 100],
      [23, 90], [28.9, 90],
      [29, 70], [33.9, 70],
      [34, 50], [37.9, 50],
    ];
    for (const [feelsLike, points] of expected) expect(score({ feelsLike }), `${feelsLike} C`).toBe(points);
  });

  it("takes points off for rain above 50% and for the dark", () => {
    expect(score({ rainChance: 50 })).toBe(100);
    expect(score({ rainChance: 51 })).toBe(85);
    expect(score({ isDay: false })).toBe(90);
    expect(score({ pm25: 60, feelsLike: 35, rainChance: 90, isDay: false })).toBe(100 - 60 - 50 - 15 - 10);
  });

  it("has no score when the air or the heat is not known, and does not punish missing rain", () => {
    expect(score({ pm25: null })).toBeNull();
    expect(score({ feelsLike: null })).toBeNull();
    expect(score({ rainChance: null })).toBe(100);
  });
});

describe("hard limits come before the score", () => {
  it("breaks the air limit above AQI 200 and the heat limit from 38 C", () => {
    expect(rateHour(hour({ pm25: 125.4 })).limits).toEqual([]); // AQI 200
    expect(rateHour(hour({ pm25: 125.5 })).limits).toEqual(["air"]); // AQI 201
    expect(rateHour(hour({ feelsLike: 37.9 })).limits).toEqual([]);
    expect(rateHour(hour({ feelsLike: 38 })).limits).toEqual(["heat"]);
    expect(rateHour(hour({ pm25: 300, feelsLike: 45 }))).toMatchObject({ limits: ["air", "heat"], score: null });
  });

  it("never suggests an hour that breaks a limit, even when every other hour is much worse", () => {
    const advice = advise(day({ pm25: 126 }, { feelsLike: 38 }, { pm25: 125, feelsLike: 37, rainChance: 100, isDay: false }));
    expect(advice).toMatchObject({ kind: "run", hour: { pm25: 125 } });
  });

  it("never suggests one in 2,000 random days", () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 2000; i++) {
      const hours = Array.from({ length: 24 }, (_, index) =>
        rateHour(hour({ pm25: random() * 260, feelsLike: random() * 50 - 2, rainChance: random() * 100, isDay: random() > 0.5 }, index)),
      );
      const advice = advise(hours);
      if (advice.kind === "run") {
        expect(advice.hour.aqi).toBeLessThanOrEqual(200);
        expect(advice.hour.feelsLike).toBeLessThan(38);
        expect(advice.hour.score).toBe(Math.max(...hours.map((one) => one.score ?? -Infinity)));
      } else {
        expect(hours.every((one) => one.limits.length > 0)).toBe(true);
      }
    }
  });

  it("says to stay in when every hour breaks a limit, and admits when it does not know", () => {
    expect(advise(day({ pm25: 200 }, { feelsLike: 40 }))).toEqual({ kind: "stay_in" });
    expect(advise(day({ pm25: 200 }, { pm25: null }))).toEqual({ kind: "unknown" });
    expect(advise([])).toEqual({ kind: "unknown" });
  });
});

describe("the suggested hour", () => {
  it("is the cleaner one when two hours have the same score, and the earlier one after that", () => {
    const cleaner = advise(day({ pm25: 30 }, { pm25: 20 }, { pm25: 25 }));
    expect(cleaner).toMatchObject({ hour: { pm25: 20, score: 90 }, reason: "cleanest" });
    const hours = day({ pm25: 20 }, { pm25: 20 });
    expect(advise(hours)).toMatchObject({ hour: { start: hours[0].start } });
  });

  it("warns people with asthma or a heart or lung problem from AQI 151 to 200", () => {
    expect(rateHour(hour({ pm25: 55.4 })).needsCare).toBe(false);
    expect(rateHour(hour({ pm25: 55.5 })).needsCare).toBe(true);
    expect(rateHour(hour({ pm25: 125.4 })).needsCare).toBe(true);
    expect(rateHour(hour({ pm25: 125.5 })).needsCare).toBe(false); // the hard limit says more
  });

  it("gives a reason that is true", () => {
    // Cleanest: no hour has less PM2.5.
    expect(advise(day({ pm25: 40 }, { pm25: 12 }))).toMatchObject({ reason: "cleanest" });
    // Coolest: another hour is cleaner, but it is too hot then.
    expect(advise(day({ pm25: 8, feelsLike: 36 }, { pm25: 12, feelsLike: 26 }))).toMatchObject({ hour: { pm25: 12 }, reason: "coolest" });
    // Best mix: a cleaner hour is dark and wet, and on a cool day the temperature is no reason.
    expect(advise(day({ pm25: 10, isDay: false, rainChance: 80 }, { pm25: 12 }))).toMatchObject({ hour: { pm25: 12 }, reason: "best_mix" });
  });
});

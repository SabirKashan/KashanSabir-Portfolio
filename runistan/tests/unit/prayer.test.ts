import { describe, expect, it } from "vitest";
import { prayerTimes } from "@/lib/best-time/prayer";
import { clockOf } from "@/lib/time";

const islamabad = { lat: 33.6844, lng: 73.0479 };
const clock = (date: Date) => {
  const { hour, minute } = clockOf(date);
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
};

describe("prayer times", () => {
  it("uses the Karachi method and the Hanafi Asr", () => {
    const from = new Date("2026-12-23T19:00:00Z"); // midnight in Pakistan
    const times = prayerTimes(islamabad, from, new Date(from.getTime() + 86_400_000));
    expect(Object.fromEntries(times.map(({ name, at }) => [name, clock(at)]))).toEqual({
      fajr: "05:40",
      sunrise: "07:10",
      dhuhr: "12:08",
      asr: "15:27",
      maghrib: "17:05",
      isha: "18:34",
    });
  });

  it("takes the date in Pakistan, also when it is still yesterday in UTC", () => {
    // 01:30 on 25 December in Pakistan is 20:30 on 24 December in UTC.
    const times = prayerTimes(islamabad, new Date("2026-12-24T20:30:00Z"), new Date("2026-12-25T20:30:00Z"));
    expect(times).toHaveLength(6);
    expect(times[0].at.toISOString().slice(0, 13)).toBe("2026-12-25T00");
    const order = times.map(({ at }) => at.getTime());
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });
});

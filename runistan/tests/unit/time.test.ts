import { describe, expect, it } from "vitest";
import { addDays, clockOf, dayOf, daysBetween, endOfMonth, fromPakistan, isDay, nextFullHour, timeInputValue, weekdayOf } from "@/lib/time";

describe("time in Pakistan", () => {
  it("changes the day at midnight in Pakistan, not in UTC", () => {
    expect(dayOf(new Date("2026-12-24T18:59:59Z"))).toBe("2026-12-24");
    expect(dayOf(new Date("2026-12-24T19:00:00Z"))).toBe("2026-12-25");
  });

  it("goes from UTC to the clock and back", () => {
    const start = fromPakistan("2026-12-25", "19:30");
    expect(start.toISOString()).toBe("2026-12-25T14:30:00.000Z");
    expect(clockOf(start)).toEqual({ hour: 19, minute: 30 });
    expect(timeInputValue(start)).toBe("19:30");
  });

  it("counts days over the end of a year and a leap day", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(daysBetween("2026-12-24", "2027-01-03")).toBe(10);
    expect(daysBetween("2028-02-28", "2028-03-01")).toBe(2);
    expect(endOfMonth("2027-07-01")).toBe("2027-07-31");
    expect(endOfMonth("2028-02-01")).toBe("2028-02-29");
  });

  it("knows the weekday, with Monday as 1", () => {
    expect(weekdayOf("2026-12-24")).toBe(4); // a Thursday
    expect(weekdayOf("2027-01-03")).toBe(7); // a Sunday
  });

  it("finds the next full hour", () => {
    expect(nextFullHour(new Date("2026-12-24T12:00:01Z")).toISOString()).toBe("2026-12-24T13:00:00.000Z");
    expect(nextFullHour(new Date("2026-12-24T12:00:00Z")).toISOString()).toBe("2026-12-24T12:00:00.000Z");
  });

  it("accepts only real dates", () => {
    expect(isDay("2028-02-29")).toBe(true);
    for (const wrong of ["2027-02-29", "2027-13-01", "2027-1-1", "tomorrow", ""]) expect(isDay(wrong), wrong).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { bestTimes, officialSeconds } from "@/lib/results/best-times";
import { formatDuration, parseDuration } from "@/lib/results/duration";

const result = (id: string, distance_km: number | null, chip_seconds: number | null, gun_seconds: number | null) => ({
  id, distance_km, chip_seconds, gun_seconds,
});

describe("best times", () => {
  it("uses the chip time, or the gun time when the chip time is missing", () => {
    expect(officialSeconds(result("a", 5, 1500, 1520))).toBe(1500);
    expect(officialSeconds(result("a", 5, null, 1520))).toBe(1520);
  });

  it("compares the chip time of one race with the gun time of another", () => {
    const best = bestTimes([result("chip", 5, 1500, 1600), result("gun", 5, null, 1490), result("slow gun", 5, 1510, 1400)]);
    expect(best["5k"]?.id).toBe("gun");
  });

  it("keeps 5K, 10K, half and full apart and leaves out other distances", () => {
    const best = bestTimes([
      result("5", 5, 1500, null), result("10", 10, 3000, null), result("21", 21, 6400, null), result("half", 21.0975, 6500, null),
      result("42", 42.195, 14000, null), result("14", 14, 100, null), result("relay", null, 100, null),
    ]);
    expect(Object.fromEntries(Object.entries(best).map(([group, one]) => [group, one?.id]))).toEqual({ "5k": "5", "10k": "10", half: "21", full: "42" });
  });

  it("is empty when there are no results", () => {
    expect(bestTimes([])).toEqual({ "5k": null, "10k": null, half: null, full: null });
  });
});

describe("race times", () => {
  it("reads the ways people write a time", () => {
    expect(parseDuration("25:31")).toBe(1531);
    expect(parseDuration("0:25:31")).toBe(1531);
    expect(parseDuration("00:25:31.9")).toBe(1531);
    expect(parseDuration("3:59:07")).toBe(14347);
    expect(parseDuration("75:20")).toBe(4520);
  });

  it("refuses everything else", () => {
    for (const wrong of ["", "DNF", "25", "25:61", "1:75:20", "1:2:3", "0:00", "-5:00", "12:00:00:00", "25.31"]) {
      expect(parseDuration(wrong), wrong).toBeNull();
    }
  });

  it("writes a time", () => {
    expect(formatDuration(1531)).toBe("25:31");
    expect(formatDuration(3909)).toBe("1:05:09");
  });
});

import { describe, expect, it } from "vitest";
import { aqiFromPm25 } from "@/lib/best-time/aqi";

describe("PM2.5 to AQI with the US EPA 2024 breakpoints", () => {
  it("gives 104 for 36.9 and 195 for 117.8", () => {
    expect(aqiFromPm25(36.9)).toBe(104);
    expect(aqiFromPm25(117.8)).toBe(195);
  });

  it("gives the exact AQI at both ends of every band", () => {
    const ends = [
      [0, 0], [9.0, 50],
      [9.1, 51], [35.4, 100],
      [35.5, 101], [55.4, 150],
      [55.5, 151], [125.4, 200],
      [125.5, 201], [225.4, 300],
      [225.5, 301], [325.4, 500],
    ];
    for (const [pm25, aqi] of ends) expect(aqiFromPm25(pm25), String(pm25)).toBe(aqi);
  });

  it("has no gaps between the bands and never goes down", () => {
    let last = 0;
    for (let i = 0; i <= 40_000; i++) {
      const aqi = aqiFromPm25(i / 100);
      expect(aqi).toBeGreaterThanOrEqual(last);
      last = aqi;
    }
    expect(aqiFromPm25(9.04)).toBe(50);
    expect(aqiFromPm25(125.49)).toBe(200);
  });

  it("stays at 500 for dirtier air", () => {
    expect(aqiFromPm25(325.5)).toBe(500);
    expect(aqiFromPm25(900)).toBe(500);
  });
});

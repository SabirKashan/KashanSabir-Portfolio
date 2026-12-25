import { describe, expect, it } from "vitest";
import { luminance, textOn } from "@/lib/colour";
import { ramadanPlan } from "@/lib/ramadan";

const cities = { islamabad: { lat: 33.6844, lng: 73.0479 }, karachi: { lat: 24.8607, lng: 67.0011 } };
const minutes = (from: Date, to: Date) => (to.getTime() - from.getTime()) / 60_000;

describe("the Ramadan plan", () => {
  it("places easy runs around sehri and iftar, and never late in the fast", () => {
    for (const place of Object.values(cities)) {
      const plan = ramadanPlan(place);
      expect(plan).toHaveLength(30);
      for (const { sehriEnds, iftar, run } of plan) {
        expect(minutes(sehriEnds, iftar)).toBeGreaterThan(11 * 60);
        if (!run) continue;
        expect(minutes(run.from, run.to)).toBeLessThanOrEqual(30);
        if (run.when === "beforeIftar") expect(minutes(run.to, iftar)).toBe(10);
        if (run.when === "afterIftar") expect(minutes(iftar, run.from)).toBe(120);
        if (run.when === "beforeSehri") expect(minutes(run.to, sehriEnds)).toBe(50);
      }
      // Three runs a week, and never on two days in a row.
      expect(plan.slice(0, 7).filter(({ run }) => run)).toHaveLength(3);
      for (let i = 1; i < 7; i++) expect(plan[i].run && plan[i - 1].run).toBeFalsy();
    }
  });

  it("gives each city its own times", () => {
    const [north, south] = [ramadanPlan(cities.islamabad)[0], ramadanPlan(cities.karachi)[0]];
    expect(minutes(north.iftar, south.iftar)).toBeGreaterThan(20);
  });
});

describe("text on the colour of a brand", () => {
  it("can always be read", () => {
    for (const colour of ["#000000", "#ffffff", "#ffb000", "#c6362c", "#1a7a4d", "#00aaff", "#808080", "#ff0000"]) {
      const [a, b] = [luminance(colour), luminance(textOn(colour))];
      expect((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), colour).toBeGreaterThanOrEqual(3.9);
    }
  });
});

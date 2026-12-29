import { describe, expect, it } from "vitest";
import { goalRange, paceOf, planDistances, splitsOf } from "@/lib/pacing";

describe("a plan for a race", () => {
  it("starts the slider inside its range, on one of its steps", () => {
    for (const km of [1, 5, 10, 21.1, 42.2, 50, 100]) {
      const { min, max, start, step } = goalRange(km);
      expect(min).toBeLessThan(start);
      expect(start).toBeLessThan(max);
      for (const value of [min, max, start]) expect(value % step).toBe(0);
    }
  });

  it("works out the pace", () => {
    expect(paceOf(10, 3600)).toBe(360);
    expect(paceOf(42.195, 4 * 3600)).toBe(341);
  });

  it("gives each mark its time and ends at the finish", () => {
    expect(splitsOf(5, 1500)).toEqual([1, 2, 3, 4, 5].map((km) => ({ km, seconds: km * 300 })));
    const marathon = splitsOf(42.2, 15192);
    expect(marathon.map(({ km }) => km)).toEqual([5, 10, 15, 20, 25, 30, 35, 40, 42.2]);
    expect(marathon[1].seconds).toBe(3600);
    expect(marathon.at(-1)).toEqual({ km: 42.2, seconds: 15192 });
  });

  it("leaves out a mark right before the finish", () => {
    expect(splitsOf(10.05, 3600).map(({ km }) => km).slice(-2)).toEqual([9, 10.05]);
  });

  it("is only for distances that someone can run", () => {
    const list = [{ km: 10, is_kids: false }, { km: null, is_kids: false }, { km: 2, is_kids: true }];
    expect(planDistances(list)).toEqual([list[0]]);
  });
});

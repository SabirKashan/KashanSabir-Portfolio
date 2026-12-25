import { describe, expect, it } from "vitest";
import { toReading, type ReaderAnswer } from "@/lib/pictures/reader";

const clear: ReaderAnswer = {
  is_finished_run: true, distance: 10.02, unit: "km", date: "2027-01-05", date_is_written: true, duration: "0:55:12", all_clear: true,
};
const read = (more: Partial<ReaderAnswer> = {}) => toReading({ ...clear, ...more }, "2027-01-06");

describe("the answer of the screenshot reader", () => {
  it("becomes numbers for the form", () => {
    expect(read()).toEqual({ day: "2027-01-05", km: 10.02, seconds: 3312, sure: true });
    expect(read({ distance: 6.2, unit: "mi" })).toMatchObject({ km: 9.98, sure: true });
  });

  it("is only sure when every value is there and nothing is in doubt", () => {
    const doubts: Partial<ReaderAnswer>[] = [
      { is_finished_run: false }, { date_is_written: false }, { all_clear: false },
      { distance: null }, { unit: null }, { date: null }, { duration: null },
    ];
    for (const doubt of doubts) expect(read(doubt).sure, JSON.stringify(doubt)).toBe(false);
  });

  it("leaves out a value that makes no sense, and keeps the others", () => {
    const wrong: [Partial<ReaderAnswer>, string][] = [
      [{ date: "2027-01-07" }, "day"], [{ date: "2027-02-30" }, "day"], [{ date: "yesterday" }, "day"],
      [{ distance: 0 }, "km"], [{ distance: -5 }, "km"], [{ distance: 4200 }, "km"], [{ duration: "5:30 /km" }, "seconds"],
    ];
    for (const [answer, field] of wrong) {
      expect(read(answer), JSON.stringify(answer)).toEqual({ day: "2027-01-05", km: 10.02, seconds: 3312, [field]: null, sure: false });
    }
  });
});

import { describe, expect, it } from "vitest";
import { decodeCsv, readResultsCsv, type CsvDistance, type CsvReport } from "@/lib/results/csv";

const distances: CsvDistance[] = [
  { id: "kids", label: "Kids race", km: null, is_kids: true },
  { id: "five", label: "5K", km: 5, is_kids: false },
  { id: "ten", label: "10K", km: 10, is_kids: false },
  { id: "half", label: "Half marathon", km: 21.0975, is_kids: false },
  { id: "full", label: "Full marathon", km: 42.195, is_kids: false },
];
const header = "bib,name,gender,distance,chip_time,gun_time,overall_rank,gender_rank";
const read = (...rows: string[]) => readResultsCsv([header, ...rows].join("\n"), distances);
const good = (report: CsvReport) => {
  if (!report.ok) throw new Error(`The file was refused: ${JSON.stringify(report.problem)}`);
  return report;
};
const codes = (row: string) => good(read(row)).errors.flatMap((error) => error.problems.map((problem) => problem.code));

/** 500 rows of made-up finishers. They exist only in this test. */
function bigFile() {
  const rows = Array.from({ length: 500 }, (_, i) => `${1000 + i},Test Runner ${i},${i % 2 ? "M" : "F"},5K,${20 + (i % 40)}:${String(i % 60).padStart(2, "0")},,${i + 1},`);
  rows[9] = "1009,,M,5K,25:00,,10,"; // row 11: no name
  rows[99] = "1099,Test Runner 99,M,7K,25:00,,100,"; // row 101: a distance this race does not have
  rows[199] = "1199,Test Runner 199,M,5K,25:75,,200,"; // row 201: 75 seconds
  rows[299] = "1000,Test Runner 299,M,5K,25:00,,300,"; // row 301: the bib of row 2
  rows[499] = "1499,Test Runner 499,M,5K,,,500,"; // row 501: no time
  return rows;
}

describe("a file with 500 rows and 5 broken rows", () => {
  it("gives 495 results and lists the 5 errors with their row numbers", () => {
    const report = good(read(...bigFile()));
    expect(report.results).toHaveLength(495);
    expect(report.errors).toEqual([
      { row: 11, problems: [{ code: "no_name" }] },
      { row: 101, problems: [{ code: "unknown_distance", value: "7K" }] },
      { row: 201, problems: [{ code: "bad_chip_time", value: "25:75" }] },
      { row: 301, problems: [{ code: "double_bib", value: "1000", row: 2 }] },
      { row: 501, problems: [{ code: "no_time" }] },
    ]);
  });
});

describe("one row", () => {
  it("is read as numbers and clean text", () => {
    expect(good(read(' 12 ,"  Sana   Khan ",female,Half Marathon,1:58:03,1:59:10,40,8')).results).toEqual([
      { race_distance_id: "half", bib: "12", name: "Sana Khan", gender: "F", chip_seconds: 7083, gun_seconds: 7150, overall_rank: 40, gender_rank: 8 },
    ]);
  });

  it("can leave out what the organiser does not have", () => {
    expect(good(read("7,Ali,,5K,,31:00,,")).results).toEqual([
      { race_distance_id: "five", bib: "7", name: "Ali", gender: null, chip_seconds: null, gun_seconds: 1860, overall_rank: null, gender_rank: null },
    ]);
  });

  it("knows the usual ways to write a distance", () => {
    for (const [text, id] of [
      ["5k", "five"], ["5 KM", "five"], ["5.0 km", "five"], ["5", "five"], ["10km", "ten"],
      ["half", "half"], ["HM", "half"], ["21K", "half"], ["21.1 km", "half"], ["marathon", "full"], ["42.2", "full"], ["Full Marathon", "full"],
    ]) {
      expect(good(read(`1,Ali,M,${text},5:00:00,,,`)).results.map((row) => row.race_distance_id), text).toEqual([id]);
    }
  });

  it("does not guess between two races of the same length", () => {
    const two = [...distances, { id: "trail", label: "Trail 5K", km: 5, is_kids: false }];
    const file = (text: string) => good(readResultsCsv(`${header}\n1,Ali,M,${text},30:00,,,`, two));
    expect(file("Trail 5K").results[0].race_distance_id).toBe("trail");
    expect(file("5K").results[0].race_distance_id).toBe("five");
    expect(file("5.0 km").errors[0].problems[0].code).toBe("unclear_distance");
  });

  it("leaves out kids' races", () => {
    for (const text of ["Kids race", "kids run", "Children 1K"]) expect(codes(`1,Ali,M,${text},5:00,,,`), text).toEqual(["kids"]);
  });

  it("catches mistakes", () => {
    expect(codes(",Ali,M,5K,30:00,,,")).toEqual(["no_bib"]);
    expect(codes("1,Ali,X,5K,30:00,,,")).toEqual(["bad_gender"]);
    expect(codes("1,Ali,M,,30:00,,,")).toEqual(["no_distance"]);
    expect(codes("1,Ali,M,5K,30:00,29:00,,")).toEqual(["chip_after_gun"]);
    expect(codes("1,Ali,M,5K,30:01,30:00,,")).toEqual([]);
    expect(codes("1,Ali,M,Half marathon,1:45,,,")).toEqual(["too_fast"]); // one hour 45, written as minutes
    expect(codes("1,Ali,M,5K,30:00,,first,0")).toEqual(["bad_overall_rank", "bad_gender_rank"]);
    expect(codes("1,Ali 0300 1234567,M,5K,30:00,,,")).toEqual(["contact_in_name"]);
    expect(codes(",,Q,9K,x,y,z,w")).toEqual([
      "no_bib", "no_name", "bad_gender", "unknown_distance", "bad_chip_time", "bad_gun_time", "bad_overall_rank", "bad_gender_rank",
    ]);
  });

  it("allows the same bib in two distances", () => {
    expect(good(read("1,Ali,M,5K,30:00,,,", "1,Sana,F,10K,60:00,,,")).results).toHaveLength(2);
  });
});

describe("the whole file", () => {
  it("counts blank rows, so the numbers match the spreadsheet", () => {
    const report = good(read("1,Ali,M,5K,30:00,,,", "", ",,,,,,,", "2,,M,5K,30:00,,,"));
    expect(report.results).toHaveLength(1);
    expect(report.errors.map((error) => error.row)).toEqual([5]);
  });

  it("never reads extra columns, and says which ones", () => {
    const report = good(readResultsCsv("Bib,Name,CNIC,Phone,Distance,Chip Time\n1,Ali,61101-1234567-1,03001234567,5K,30:00", distances));
    expect(report.ignoredColumns).toEqual(["CNIC", "Phone"]);
    expect(JSON.stringify(report.results)).not.toMatch(/61101|0300/);
  });

  it("says which columns are missing", () => {
    expect(readResultsCsv("bib,name\n1,Ali", distances)).toEqual({ ok: false, problem: { code: "missing_columns", columns: ["distance", "chip_time"] } });
    expect(readResultsCsv("", distances)).toEqual({ ok: false, problem: { code: "empty" } });
    expect(readResultsCsv(header, distances)).toEqual({ ok: false, problem: { code: "empty" } });
  });

  it("reads files from Excel: semicolons, a byte order mark, other encodings and line breaks in a cell", () => {
    expect(good(readResultsCsv("\uFEFFbib;name;distance;chip_time\r\n1;Ali;5K;30:00\r\n", distances)).results).toHaveLength(1);
    expect(good(read('1,"Ali\nKhan",M,5K,30:00,,,', "2,,M,5K,30:00,,,")).errors[0].row).toBe(3);

    const utf16 = new Uint8Array([0xff, 0xfe, ...new Uint8Array(new Uint16Array([..."bib"].map((char) => char.charCodeAt(0))).buffer)]);
    expect(decodeCsv(utf16)).toBe("bib");
    expect(decodeCsv(new Uint8Array([0x4a, 0x6f, 0x73, 0xe9]))).toBe("José");
    expect(decodeCsv(new TextEncoder().encode("علی"))).toBe("علی");
    expect(decodeCsv(new Uint8Array([0x50, 0x4b, 3, 4, 0, 0]))).toBeNull(); // an .xlsx file
  });
});

import Papa from "papaparse";
import { resultImport } from "@/config/running";
import { hasContactDetails } from "@/lib/contact-details";
import { groupOf } from "@/lib/distances";
import { parseDuration } from "./duration";

/** The columns of a result file. Every other column is ignored and never stored. */
export const resultColumns = [
  "bib",
  "name",
  "gender",
  "distance",
  "chip_time",
  "gun_time",
  "overall_rank",
  "gender_rank",
] as const;
type Column = (typeof resultColumns)[number];

export interface CsvDistance {
  id: string;
  label: string;
  km: number | null;
  is_kids: boolean;
}

export interface ImportedResult {
  race_distance_id: string;
  bib: string;
  name: string;
  gender: "M" | "F" | null;
  chip_seconds: number | null;
  gun_seconds: number | null;
  overall_rank: number | null;
  gender_rank: number | null;
}

export type RowProblem =
  | { code: "no_bib" | "long_bib" | "no_name" | "long_name" | "contact_in_name" | "no_distance" | "no_time" | "chip_after_gun" }
  | { code: "unknown_distance" | "unclear_distance" | "kids" | "bad_gender" | "bad_chip_time" | "bad_gun_time" | "bad_overall_rank" | "bad_gender_rank" | "too_fast"; value: string }
  | { code: "double_bib"; value: string; row: number };

export interface RowError {
  /** The row number in the spreadsheet. The first row holds the column names. */
  row: number;
  problems: RowProblem[];
}

export type FileProblem =
  | { code: "empty" | "not_text" }
  | { code: "missing_columns"; columns: string[] }
  | { code: "too_many_rows" | "too_big"; max: number };

export type CsvReport =
  | { ok: false; problem: FileProblem }
  | {
      ok: true;
      results: ImportedResult[];
      errors: RowError[];
      /** Columns that are in the file but are not read, such as a phone number. */
      ignoredColumns: string[];
    };

/** Reads the bytes of a file that comes from Excel, Google Sheets or a timing company. */
export function decodeCsv(bytes: Uint8Array): string | null {
  if (bytes.includes(0) && !(bytes[0] === 0xff && bytes[1] === 0xfe) && !(bytes[0] === 0xfe && bytes[1] === 0xff)) {
    return null; // An .xlsx or another file that is not text.
  }
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** Checks a whole file. Good rows are ready to save, and every bad row comes back with its row number. */
export function readResultsCsv(text: string, distances: CsvDistance[]): CsvReport {
  const { data } = Papa.parse<string[]>(text.replace(/^\uFEFF/, ""), { skipEmptyLines: false });
  const isBlank = (cells: string[]) => cells.every((cell) => cell.trim() === "");
  if (data.every(isBlank)) return { ok: false, problem: { code: "empty" } };

  const header = data[0].map((cell) => cell.trim().toLowerCase().replace(/[\s-]+/g, "_"));
  const position = new Map(header.map((name, i) => [name, i]));
  const missing: string[] = ["bib", "name", "distance"].filter((column) => !position.has(column));
  if (!position.has("chip_time") && !position.has("gun_time")) missing.push("chip_time");
  if (missing.length > 0) return { ok: false, problem: { code: "missing_columns", columns: missing } };

  const body = data.slice(1).map((cells, i) => ({ cells, row: i + 2 })).filter(({ cells }) => !isBlank(cells));
  if (body.length === 0) return { ok: false, problem: { code: "empty" } };
  if (body.length > resultImport.maxRows) {
    return { ok: false, problem: { code: "too_many_rows", max: resultImport.maxRows } };
  }

  const results: ImportedResult[] = [];
  const errors: RowError[] = [];
  const firstRowOfBib = new Map<string, number>();

  for (const { cells, row } of body) {
    const cell = (column: Column) => (cells[position.get(column) ?? -1] ?? "").trim().replace(/\s+/g, " ");
    const problems: RowProblem[] = [];
    const result = readRow(cell, distances, problems);

    if (result && problems.length === 0) {
      const key = `${result.race_distance_id} ${result.bib.toLowerCase()}`;
      const first = firstRowOfBib.get(key);
      if (first === undefined) firstRowOfBib.set(key, row);
      else problems.push({ code: "double_bib", value: result.bib, row: first });
    }

    if (result && problems.length === 0) results.push(result);
    else errors.push({ row, problems });
  }

  return {
    ok: true,
    results,
    errors,
    ignoredColumns: data[0].map((cell) => cell.trim()).filter((name, i) => name && !(resultColumns as readonly string[]).includes(header[i])),
  };
}

function readRow(cell: (column: Column) => string, distances: CsvDistance[], problems: RowProblem[]): ImportedResult | null {
  const bib = cell("bib");
  if (!bib) problems.push({ code: "no_bib" });
  else if (bib.length > 20) problems.push({ code: "long_bib" });

  const name = cell("name");
  if (!name) problems.push({ code: "no_name" });
  else if (name.length > 120) problems.push({ code: "long_name" });
  else if (hasContactDetails(name)) problems.push({ code: "contact_in_name" });

  const gender = readGender(cell("gender"));
  if (gender === undefined) problems.push({ code: "bad_gender", value: cell("gender") });

  const distance = readDistance(cell("distance"), distances, problems);

  const time = (column: "chip_time" | "gun_time") => {
    const text = cell(column);
    if (!text) return null;
    const seconds = parseDuration(text);
    if (seconds === null) problems.push({ code: `bad_${column}`, value: text });
    return seconds;
  };
  const chip = time("chip_time");
  const gun = time("gun_time");
  if (!cell("chip_time") && !cell("gun_time")) problems.push({ code: "no_time" });
  if (chip !== null && gun !== null && chip > gun + resultImport.chipAfterGunSeconds) problems.push({ code: "chip_after_gun" });

  const seconds = chip ?? gun;
  if (seconds !== null && distance?.km && seconds < distance.km * resultImport.fastestSecondsPerKm) {
    problems.push({ code: "too_fast", value: cell(chip !== null ? "chip_time" : "gun_time") });
  }

  const rank = (column: "overall_rank" | "gender_rank") => {
    const text = cell(column);
    if (!text) return null;
    if (/^[1-9]\d{0,5}$/.test(text)) return Number(text);
    problems.push({ code: `bad_${column}`, value: text });
    return null;
  };
  const overall = rank("overall_rank");
  const inGender = rank("gender_rank");

  if (!distance) return null;
  return {
    race_distance_id: distance.id,
    bib,
    name,
    gender: gender ?? null,
    chip_seconds: chip,
    gun_seconds: gun,
    overall_rank: overall,
    gender_rank: inGender,
  };
}

function readGender(text: string): "M" | "F" | null | undefined {
  if (!text) return null;
  if (/^(m|male|man|men)$/i.test(text)) return "M";
  if (/^(f|female|w|woman|women)$/i.test(text)) return "F";
  return undefined;
}

const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9.]+/g, "");

/** Finds the distance by its own label first, and then by what people usually write, such as "21.1 km". */
function readDistance(text: string, distances: CsvDistance[], problems: RowProblem[]): CsvDistance | null {
  if (!text) {
    problems.push({ code: "no_distance" });
    return null;
  }

  const exact = distances.filter((distance) => plain(distance.label) === plain(text));
  const found = exact.length > 0 ? exact : distances.filter((distance) => !distance.is_kids && groupMatches(text, distance));
  if (found.length > 1) {
    problems.push({ code: "unclear_distance", value: text });
    return null;
  }
  if (found.length === 1 && !found[0].is_kids) return found[0];

  const kids = found.length === 1 || /\b(kid|kids|child|children|junior|fun run)\b/i.test(text);
  problems.push({ code: kids ? "kids" : "unknown_distance", value: text });
  return null;
}

function groupMatches(text: string, distance: CsvDistance): boolean {
  if (distance.km === null) return false;
  const word = plain(text);
  const group = groupOf(distance);
  if (["half", "halfmarathon", "hm"].includes(word)) return group === "half";
  if (["full", "fullmarathon", "marathon", "fm"].includes(word)) return group === "full";
  const km = /^(\d+(?:\.\d+)?)(k|km|kms)?$/.exec(word);
  if (!km) return false;
  const value = Number(km[1]);
  return Math.abs(value - distance.km) < 0.05 || (group !== "other" && group !== "longer" && groupOf({ km: value }) === group);
}

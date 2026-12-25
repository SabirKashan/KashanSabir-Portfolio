import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach } from "vitest";

/**
 * Runs the database tests on an in-memory Postgres, so "npm test" needs nothing else.
 * Set TEST_DATABASE_URL to run the same tests on a real Supabase database.
 * Every test runs in a transaction that is rolled back.
 */

type Row = Record<string, unknown>;

interface Driver {
  query(sql: string, params?: unknown[]): Promise<{ rows: Row[] }>;
  exec(sql: string): Promise<unknown>;
  close(): Promise<void>;
}

const url = process.env.TEST_DATABASE_URL;
const supabaseDir = path.resolve(__dirname, "../../supabase");

/** True when the database holds the seed data and nothing else. */
export const isFreshDatabase = !url;

async function connect(): Promise<Driver> {
  if (url) {
    const client = new pg.Client({ connectionString: url });
    await client.connect();
    return {
      query: (sql, params) => client.query(sql, params),
      exec: (sql) => client.query(sql),
      close: () => client.end(),
    };
  }

  const lite = await PGlite.create({ extensions: { pg_trgm, pgcrypto } });
  await lite.exec(readFileSync(path.join(__dirname, "supabase-stub.sql"), "utf8"));
  const migrations = path.join(supabaseDir, "migrations");
  for (const file of readdirSync(migrations).sort()) {
    await lite.exec(readFileSync(path.join(migrations, file), "utf8"));
  }
  await lite.exec(readFileSync(path.join(supabaseDir, "seed.sql"), "utf8"));
  return {
    query: (sql, params) => lite.query<Row>(sql, params),
    exec: (sql) => lite.exec(sql),
    close: () => lite.close(),
  };
}

let driver: Driver;

export function withDatabase() {
  beforeAll(async () => {
    driver = await connect();
  });
  afterAll(async () => {
    await driver.close();
  });
  beforeEach(async () => {
    await driver.exec("begin");
  });
  afterEach(async () => {
    await driver.exec("rollback");
  });
}

/** Runs a query as the database owner, without any access rules. */
export async function sql<T = Row>(text: string, params?: unknown[]): Promise<T[]> {
  return (await driver.query(text, params)).rows as T[];
}

export async function one<T = Row>(text: string, params?: unknown[]): Promise<T> {
  const rows = await sql<T>(text, params);
  if (rows.length !== 1) throw new Error(`Expected one row, got ${rows.length}: ${text}`);
  return rows[0];
}

let savepoint = 0;

/** Runs queries the way the app does: as this signed-in user, or as a visitor when the id is null. */
export async function as<T>(userId: string | null, run: () => Promise<T>): Promise<T> {
  const name = `as_user_${++savepoint}`;
  const role = userId ? "authenticated" : "anon";
  await driver.exec(`savepoint ${name}`);
  try {
    await driver.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify(userId ? { sub: userId, role } : { role }),
    ]);
    await driver.exec(`set local role ${role}`);
    const result = await run();
    await driver.exec("reset role");
    await driver.query("select set_config('request.jwt.claims', '', true)");
    await driver.exec(`release savepoint ${name}`);
    return result;
  } catch (error) {
    await driver.exec(`rollback to savepoint ${name}`);
    throw error;
  }
}

/** Runs one query as the owner that has to fail, without breaking the test's transaction. */
export async function attempt(text: string, params?: unknown[]): Promise<void> {
  const name = `attempt_${++savepoint}`;
  await driver.exec(`savepoint ${name}`);
  try {
    await driver.query(text, params);
    await driver.exec(`release savepoint ${name}`);
  } catch (error) {
    await driver.exec(`rollback to savepoint ${name}`);
    throw error;
  }
}

let counter = 0;
const next = () => `${Date.now().toString(36)}${(++counter).toString(36)}`;

export async function createUser(
  options: { name?: string; adult?: boolean | null; isPublic?: boolean; role?: "runner" | "admin" } = {},
): Promise<string> {
  const { id } = await one<{ id: string }>(
    "insert into auth.users (id, email) values (gen_random_uuid(), $1) returning id",
    [`${next()}@example.test`],
  );
  await sql(
    "update public.profiles set display_name = $2, is_adult = $3, is_public = $4, role = $5 where user_id = $1",
    [id, options.name ?? "Test Runner", options.adult ?? null, options.isPublic ?? false, options.role ?? "runner"],
  );
  return id;
}

export async function handleOf(userId: string): Promise<string> {
  return (await one<{ handle: string }>("select handle from public.profiles where user_id = $1", [userId])).handle;
}

export async function createClub(options: { womenOnly?: boolean; leader?: string } = {}): Promise<string> {
  const { id } = await one<{ id: string }>(
    `insert into public.clubs (slug, name, city_id, women_only)
     values ($1, 'Test Club', (select id from public.cities where slug = 'islamabad'), $2) returning id`,
    [`test-club-${next()}`, options.womenOnly ?? false],
  );
  if (options.leader) {
    await sql("insert into public.club_leaders (club_id, user_id) values ($1, $2)", [id, options.leader]);
  }
  return id;
}

/** A weekly run that starts about a day from now, so all of its dates are still to come. */
export async function createWeeklyRun(clubId: string, options: { womenOnly?: boolean } = {}): Promise<string> {
  const { id } = await one<{ id: string }>(
    `insert into public.weekly_runs
       (club_id, title, weekday, start_time, area, meeting_point, map_url, run_type, women_only)
     select $1, $2, extract(isodow from tomorrow)::smallint, '12:00', 'Test Area', 'Secret Gate 4',
       'https://maps.example.test/gate-4', 'road', $3
     from (select (now() at time zone 'Asia/Karachi')::date + 2 as tomorrow) as day
     returning id`,
    [clubId, `Test Run ${next()}`, options.womenOnly ?? false],
  );
  return id;
}

export interface Session {
  id: string;
  starts_at: Date;
  week_start: unknown;
  status: string;
  note: string | null;
  meeting_point: string | null;
  edited: boolean;
}

export async function sessionsOf(weeklyRunId: string): Promise<Session[]> {
  return sql<Session>("select * from public.run_sessions where weekly_run_id = $1 order by starts_at", [weeklyRunId]);
}

/** A race that was held a number of days ago in Pakistan. A negative number is in the future. */
export async function createRace(daysAgo: number, options: { confirmed?: boolean } = {}): Promise<{ id: string; distanceId: string }> {
  const { id } = await one<{ id: string }>(
    `insert into public.races (slug, name, organiser, city_id, race_date, date_confirmed)
     select $1, 'Test Race', 'Test Organiser', (select id from public.cities where slug = 'islamabad'),
       case when $3 then day else date_trunc('month', day::timestamp)::date end, $3
     from (select (now() at time zone 'Asia/Karachi')::date - $2::integer as day) as race_day
     returning id`,
    [`test-race-${next()}`, daysAgo, options.confirmed ?? true],
  );
  return { id, distanceId: await createDistance(id, "10K", 10) };
}

export async function createDistance(raceId: string, label: string, km: number | null, isKids = false): Promise<string> {
  const { id } = await one<{ id: string }>(
    "insert into public.race_distances (race_id, label, km, is_kids) values ($1, $2, $3, $4) returning id",
    [raceId, label, km, isKids],
  );
  return id;
}

export async function createResult(
  race: { id: string; distanceId: string },
  options: { name?: string; bib?: string; chip?: number | null; gun?: number | null; hidden?: boolean } = {},
): Promise<string> {
  const { id } = await one<{ id: string }>(
    `insert into public.results (race_id, race_distance_id, bib, name, chip_seconds, gun_seconds, overall_rank, hidden)
     values ($1, $2, $3, $4, $5, $6, 1, $7) returning id`,
    [
      race.id,
      race.distanceId,
      options.bib ?? next(),
      options.name ?? "Test Finisher",
      options.chip === undefined ? 3000 : options.chip,
      options.gun === undefined ? 3010 : options.gun,
      options.hidden ?? false,
    ],
  );
  return id;
}

export async function createClaim(resultId: string, userId: string, status = "approved"): Promise<string> {
  const { id } = await one<{ id: string }>(
    "insert into public.result_claims (result_id, user_id, status) values ($1, $2, $3) returning id",
    [resultId, userId, status],
  );
  return id;
}

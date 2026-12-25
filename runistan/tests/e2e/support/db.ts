import { randomBytes } from "node:crypto";
import pg from "pg";
import { databaseUrl } from "./setup";

/**
 * Test data for the browser tests. It goes straight into the local database, past the rules of the app.
 * Everything here gets a name that starts with "e2e-", and clean-up.ts deletes it again.
 */
const pool = new pg.Pool({ connectionString: databaseUrl, max: 2, allowExitOnIdle: true });

type Row = Record<string, unknown>;

export async function sql<T extends Row = Row>(text: string, values: unknown[] = []): Promise<T[]> {
  return (await pool.query<T>(text, values)).rows;
}

export async function one<T extends Row = Row>(text: string, values: unknown[] = []): Promise<T> {
  const rows = await sql<T>(text, values);
  if (rows.length !== 1) throw new Error(`Expected one row, got ${rows.length}: ${text}`);
  return rows[0];
}

/** A short piece of text that no other test uses. */
export const unique = () => randomBytes(4).toString("hex");

export interface TestClub {
  id: string;
  slug: string;
  name: string;
}

export async function createClub({ womenOnly = false } = {}): Promise<TestClub> {
  const mark = unique();
  return one<TestClub & Row>(
    `insert into public.clubs (slug, name, city_id, women_only)
     values ($1, $2, (select id from public.cities where slug = 'islamabad'), $3) returning id, slug, name`,
    [`e2e-club-${mark}`, `Test Club ${mark}`, womenOnly],
  );
}

export const makeLeader = (clubId: string, userId: string) =>
  sql("insert into public.club_leaders (club_id, user_id) values ($1, $2)", [clubId, userId]);

interface WeeklyRun {
  /** 1 is Monday and 7 is Sunday. Left out, the run is every day from now on: today. */
  weekday?: number;
  time?: string;
  womenOnly?: boolean;
}

export async function createWeeklyRun(clubId: string, { weekday, time = "23:59", womenOnly = false }: WeeklyRun = {}) {
  const mark = unique();
  const [title, place] = [`Test Run ${mark}`, `Gate ${mark}`];
  const { id } = await one<{ id: string }>(
    `insert into public.weekly_runs
       (club_id, title, weekday, start_time, area, meeting_point, run_type, women_only)
     values ($1, $2, coalesce($3, extract(isodow from now() at time zone 'Asia/Karachi'))::smallint, $4,
       'Test Area', $6, 'road', $5)
     returning id`,
    [clubId, title, weekday ?? null, time, womenOnly, place],
  );
  return { id, title, place };
}

export interface TestSession {
  id: string;
  starts_at: Date;
  status: string;
  note: string | null;
}

export async function sessionsOf(weeklyRunId: string): Promise<TestSession[]> {
  return sql<TestSession & Row>(
    "select id, starts_at, status, note from public.run_sessions where weekly_run_id = $1 order by starts_at",
    [weeklyRunId],
  );
}

export const join = (sessionId: string, userId: string) =>
  sql("insert into public.rsvps (session_id, user_id) values ($1, $2)", [sessionId, userId]);

export interface TestRace {
  id: string;
  slug: string;
  name: string;
  distances: Record<string, string>;
}

/** A race that was held a number of days ago, with a 5K, a 10K and a race for kids. */
export async function createRace({ daysAgo = 7 } = {}): Promise<TestRace> {
  const mark = unique();
  const race = await one<{ id: string; slug: string; name: string }>(
    `insert into public.races (slug, name, organiser, city_id, race_date, date_confirmed)
     values ($1, $2, 'Test Organiser', (select id from public.cities where slug = 'islamabad'),
       (now() at time zone 'Asia/Karachi')::date - $3::integer, true)
     returning id, slug, name`,
    [`e2e-race-${mark}`, `Test Race ${mark}`, daysAgo],
  );
  const distances = await sql<{ id: string; label: string }>(
    `insert into public.race_distances (race_id, label, km, is_kids)
     values ($1, '5K', 5, false), ($1, '10K', 10, false), ($1, 'Kids race', 2, true) returning id, label`,
    [race.id],
  );
  return { ...race, distances: Object.fromEntries(distances.map(({ id, label }) => [label, id])) };
}

interface TestResult {
  name?: string;
  distance?: string;
  chip?: number;
  rank?: number;
}

export async function createResult(race: TestRace, { name = `Finisher ${unique()}`, distance = "5K", chip = 1498, rank = 37 }: TestResult = {}) {
  const bib = String(parseInt(unique(), 16));
  const { id } = await one<{ id: string }>(
    `insert into public.results (race_id, race_distance_id, bib, name, gender, chip_seconds, gun_seconds, overall_rank, gender_rank)
     values ($1, $2, $3, $4, 'F', $5, $5 + 8, $6, 12) returning id`,
    [race.id, race.distances[distance], bib, name, chip, rank],
  );
  return { id, bib, name };
}

export const claim = (resultId: string, userId: string, status = "approved") =>
  sql("insert into public.result_claims (result_id, user_id, status) values ($1, $2, $3)", [resultId, userId, status]);

interface TestChallenge {
  /** Days from today. */
  from?: number;
  to?: number;
  value?: number;
  winners?: number;
}

export async function createChallenge({ from = -5, to = 5, value = 10, winners = 1 }: TestChallenge = {}) {
  const mark = unique();
  return one<{ id: string; slug: string; name: string }>(
    `insert into public.challenges (slug, name, brand, colour, starts_on, ends_on, goal_type, goal_value, rules, prizes, prize_count, published)
     values ($1, $2, 'Test Brand', '#1a7a4d', private.today() + $3::integer, private.today() + $4::integer, 'total_km', $5,
       'Run outside or on a treadmill.', 'One pair of shoes.', $6, true)
     returning id, slug, name`,
    [`e2e-challenge-${mark}`, `Test Challenge ${mark}`, from, to, value, winners],
  );
}

/** Joins a challenge, with a run that counts. */
export async function runChallenge(challengeId: string, userId: string, km: number) {
  await sql("insert into public.challenge_members (challenge_id, user_id) values ($1, $2) on conflict do nothing", [challengeId, userId]);
  await sql(
    "insert into public.challenge_runs (challenge_id, user_id, run_day, km, seconds, status) values ($1, $2, private.today(), $3, 3000, 'approved')",
    [challengeId, userId, km],
  );
}

/** A season that is newer than any other, so the page of the league shows it. */
export async function createSeason(raceIds: string[] = []) {
  const mark = unique();
  const season = await one<{ id: string; slug: string; name: string }>(
    "insert into public.seasons (slug, name, created_at) values ($1, $2, now() + interval '1 day') returning id, slug, name",
    [`e2e-season-${mark}`, `Test Season ${mark}`],
  );
  for (const id of raceIds) await sql("insert into public.season_races (season_id, race_id) values ($1, $2)", [season.id, id]);
  return season;
}

/** Deletes everything that these tests have ever made, also after a run that broke off. */
export async function deleteTestData() {
  await sql("delete from auth.users where email like 'e2e-%@example.test'");
  await sql("delete from public.results where race_id in (select id from public.races where slug like 'e2e-%')");
  await sql("delete from public.races where slug like 'e2e-%'");
  await sql("delete from public.clubs where slug like 'e2e-%'");
  await sql("delete from public.challenges where slug like 'e2e-%'");
  await sql("delete from public.seasons where slug like 'e2e-%'");
}

/** Runs the lucky draw as an admin. Who may do it has its own test. */
export async function drawLots(challengeId: string) {
  const client = await pool.connect();
  try {
    await client.query("begin");
    const email = `e2e-${unique()}@example.test`;
    const { rows } = await client.query("insert into auth.users (id, email) values (gen_random_uuid(), $1) returning id", [email]);
    await client.query("update public.profiles set role = 'admin' where user_id = $1", [rows[0].id]);
    await client.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: rows[0].id, role: "authenticated" })]);
    await client.query("select public.run_lucky_draw($1)", [challengeId]);
    await client.query("update public.profiles set role = 'runner' where user_id = $1", [rows[0].id]);
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

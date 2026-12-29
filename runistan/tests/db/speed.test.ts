import { describe, expect, it } from "vitest";
import { as, createClub, createRace, createResult, createUser, createWeeklyRun, one, sessionsOf, sql, withDatabase } from "./harness";

withDatabase();

describe("the totals of a challenge", () => {
  const createChallenge = async (slug: string) =>
    (await one<{ id: string }>(
      `insert into public.challenges (slug, name, brand, starts_on, ends_on, goal_type, goal_value, published)
       values ($1, 'Test', 'Brand', private.today() - 5, private.today() + 5, 'total_km', 10, true) returning id`, [slug])).id;
  const run = async (challenge: string, user: string, km: number, status = "approved", daysAgo = 0) =>
    (await one<{ id: string }>(
      `insert into public.challenge_runs (challenge_id, user_id, run_day, km, seconds, status)
       values ($1, $2, private.today() - $5::integer, $3, 3000, $4) returning id`, [challenge, user, km, status, daysAgo])).id;

  /** What the runs themselves add up to, next to what the trigger wrote down. */
  const compare = async () => {
    const added = await sql(
      `select challenge_id, user_id, sum(km)::float as km, count(*)::int as runs, count(distinct run_day)::int as days, max(km)::float as longest
       from public.challenge_runs where status = 'approved' group by 1, 2 order by 1, 2`);
    const kept = await sql(
      "select challenge_id, user_id, km::float, runs, days, longest::float from private.challenge_totals where runs > 0 order by 1, 2");
    expect(kept).toEqual(added);
    return kept;
  };

  it("stay right when a run is approved, refused, changed, moved or deleted", async () => {
    const [challenge, other] = [await createChallenge("one"), await createChallenge("two")];
    const [a, b] = [await createUser(), await createUser()];
    for (const user of [a, b]) for (const where of [challenge, other]) {
      await sql("insert into public.challenge_members (challenge_id, user_id) values ($1, $2)", [where, user]);
    }
    const first = await run(challenge, a, 5);
    const waiting = await run(challenge, a, 7, "pending");
    await run(challenge, a, 3, "approved", 1);
    await run(challenge, b, 4);
    expect(await compare()).toHaveLength(2);

    const steps = [
      ["update public.challenge_runs set status = 'approved' where id = $1", waiting],
      ["update public.challenge_runs set km = 9 where id = $1", first],
      ["update public.challenge_runs set status = 'rejected' where id = $1", waiting],
      [`update public.challenge_runs set challenge_id = '${other}' where id = $1`, first],
      ["delete from public.challenge_runs where id = $1", first],
    ];
    for (const [text, id] of steps) {
      await sql(text, [id]);
      expect((await compare()).length, text).toBeGreaterThan(0);
    }
  });

  it("go away with the person, and nobody can read them past the leaderboard", async () => {
    const challenge = await createChallenge("one");
    const [a, b] = [await createUser(), await createUser()];
    for (const user of [a, b]) {
      await sql("insert into public.challenge_members (challenge_id, user_id) values ($1, $2)", [challenge, user]);
      await run(challenge, user, 5);
    }
    await expect(as(a, () => sql("select * from private.challenge_totals"))).rejects.toThrow(/permission denied/);
    await as(a, () => sql("delete from public.challenge_members where user_id = $1", [a]));
    await sql("delete from auth.users where id = $1", [b]);
    expect(await sql("select 1 from private.challenge_totals")).toEqual([]);
  });
});

describe("the dates of a weekly run", () => {
  it("are the next four weeks, each at the right time in Pakistan, and only once", async () => {
    const run = await createWeeklyRun(await createClub());
    for (let i = 0; i < 2; i++) await sql("select private.create_sessions()");
    const sessions = await sessionsOf(run);
    expect(sessions).toHaveLength(4);
    const wrong = await sql(
      `select 1 from public.run_sessions s join public.weekly_runs w on w.id = s.weekly_run_id
       where extract(isodow from s.starts_at at time zone 'Asia/Karachi') <> w.weekday
         or (s.starts_at at time zone 'Asia/Karachi')::time <> w.start_time
         or extract(isodow from s.week_start) <> 1`);
    expect(wrong).toEqual([]);
  });
});

describe("the search for a result", () => {
  const search = async (text: string) => (await sql<{ name: string }>("select name from public.search_results($1)", [text])).map(({ name }) => name).sort();

  it("wants every word, takes % and _ as plain letters, and cannot be used to run SQL", async () => {
    const race = await createRace(3);
    for (const name of ["Ali Khan", "Alina Shah", "Khan Bahadur", "50% Off_Course"]) await createResult(race, { name });
    expect(await search("khan ali")).toEqual(["Ali Khan"]);
    expect(await search("al")).toEqual(["Ali Khan", "Alina Shah"]);
    expect(await search("AL kh")).toEqual(["Ali Khan"]);
    expect(await search("%")).toEqual([]);
    expect(await search("0%")).toEqual(["50% Off_Course"]);
    expect(await search("f_c")).toEqual(["50% Off_Course"]);
    for (const text of ["') or true --", "$2[1]", "%s %I", "x' ; drop table public.results; --", "\\"]) expect(await search(text), text).toEqual([]);
    expect(await search("ali")).toHaveLength(2);
  });
});

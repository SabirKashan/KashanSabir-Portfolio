import { describe, expect, it } from "vitest";
import { drawWinners, isSameSeed } from "@/lib/draw";
import { as, createClaim, createDistance, createRace, createResult, createUser, one, sql, withDatabase } from "./harness";

withDatabase();

let n = 0;
async function createChallenge(from = -5, to = 5, more: { goal?: string; value?: number; prizes?: number; published?: boolean } = {}) {
  const { id } = await one<{ id: string }>(
    `insert into public.challenges (slug, name, brand, starts_on, ends_on, goal_type, goal_value, prize_count, published)
     values ($1, 'Test', 'Brand', private.today() + $2::int, private.today() + $3::int, $4, $5, $6, $7) returning id`,
    [`test-${++n}`, from, to, more.goal ?? "total_km", more.value ?? 10, more.prizes ?? 0, more.published ?? true],
  );
  return id;
}
const join = (challenge: string, user: string) =>
  as(user, () => sql("insert into public.challenge_members (challenge_id, user_id) values ($1, $2)", [challenge, user]));

interface Log { day?: number; km?: number; seconds?: number; image?: string; sure?: boolean }
const picture = () => `picture ${++n}`;
/** With "sure" the run goes in the way a vision model would send it, past the function that people call. */
async function log(challenge: string, user: string, { day = 0, km = 5, seconds = 1800, image = picture(), sure }: Log = {}) {
  const values = [challenge, day, km, seconds, image];
  if (sure === undefined) {
    return as(user, () => sql("select public.log_challenge_run($1, (now() at time zone 'Asia/Karachi')::date + $2::int, $3, $4, convert_to($5, 'UTF8'))", values));
  }
  await sql("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: user })]);
  await sql("select private.save_challenge_run($1, private.today() + $2::int, $3, $4, convert_to($5, 'UTF8'), $6)", [...values, sure]);
  await sql("select set_config('request.jwt.claims', '', true)");
}
const lastRun = (user: string) =>
  one<{ status: string; reasons: string[] }>(
    "select status, reasons from public.challenge_runs where user_id = $1 order by created_at desc limit 1", [user]);

describe("a challenge run goes to manual review", () => {
  it("when the date, the image, the pace or the reader gives a reason, and only then", async () => {
    const challenge = await createChallenge(-5, 5);
    const user = await createUser();
    await join(challenge, user);
    const first = picture();
    const cases: [Log, string[]][] = [
      [{ image: first }, []],
      [{ day: -6 }, ["outside_dates"]],
      [{ image: first }, ["same_image"]],
      [{ km: 5, seconds: 899 }, ["too_fast"]],
      [{ km: 5, seconds: 900 }, []],
      [{ sure: false }, ["not_sure"]],
    ];
    for (const [entry, reasons] of cases) {
      await log(challenge, user, { sure: true, ...entry });
      expect(await lastRun(user), JSON.stringify(entry)).toEqual({ status: reasons.length ? "pending" : "approved", reasons });
      await sql("update public.challenge_runs set created_at = now() - interval '2 days'");
    }
    await log(challenge, user, { km: 4.9, seconds: 800, sure: true });
    expect((await lastRun(user)).reasons).toEqual([]);
  });

  it("when someone sends it by hand, and also when the image came from another person", async () => {
    const challenge = await createChallenge();
    const [a, b] = [await createUser(), await createUser()];
    for (const user of [a, b]) {
      await join(challenge, user);
      await log(challenge, user, { image: "shared" });
    }
    expect((await lastRun(a)).reasons).toEqual(["not_sure"]);
    expect((await lastRun(b)).reasons).toEqual(["same_image", "not_sure"]);
    await expect(as(a, () => sql("insert into public.challenge_runs (challenge_id, user_id, run_day, km, seconds, status) values ($1, $2, now(), 9, 9, 'approved')", [challenge, a]))).rejects.toThrow(/permission denied/);
    await expect(as(a, () => sql("update public.challenge_runs set status = 'approved'"))).rejects.toThrow(/permission denied/);
    await expect(as(a, () => sql("select public.decide_challenge_run((select id from public.challenge_runs limit 1), true)"))).rejects.toThrow(/admin_only/);
  });
});

describe("challenge privacy", () => {
  it("names only people with a public page, and gives the brand only numbers", async () => {
    const challenge = await createChallenge(-5, 5, { value: 10 });
    const [open, closed] = [await createUser({ name: "Open", adult: true, isPublic: true }), await createUser({ name: "Closed" })];
    for (const user of [open, closed]) await join(challenge, user);
    await log(challenge, open, { km: 12, seconds: 5000, sure: true });
    await log(challenge, closed, { km: 5, sure: true });
    const board = await as(null, () => sql("select place, display_name, score::float, reached from public.list_leaderboard($1)", [challenge]));
    expect(board).toEqual([
      { place: 1, display_name: "Open", score: 12, reached: true },
      { place: 2, display_name: null, score: 5, reached: false },
    ]);
    const { token } = await one<{ token: string }>("select token from public.challenge_reports where challenge_id = $1", [challenge]);
    const [report] = await as(null, () => sql("select * from public.get_challenge_report($1)", [token]));
    expect(report).toMatchObject({ people_joined: 2, people_active: 2, finishers: 1 });
    expect(Object.keys(report)).toEqual(["name", "brand", "starts_on", "ends_on", "people_joined", "people_active", "total_km", "finishers"]);
    expect(await as(open, () => sql("select * from public.challenge_reports"))).toEqual([]);
  });

  it("shows a screenshot to its owner and the admin only, and deletes it 30 days after the end", async () => {
    const challenge = await createChallenge();
    const [owner, other, admin] = [await createUser(), await createUser(), await createUser({ role: "admin" })];
    await join(challenge, owner);
    await log(challenge, owner);
    const count = async (who: string) => (await as(who, () => sql("select run_id from public.challenge_screenshots"))).length;
    expect([await count(owner), await count(other), await count(admin)]).toEqual([1, 0, 1]);
    const end = async (days: number) => {
      await sql("update public.challenges set starts_on = private.today() - 90, ends_on = private.today() - $2::int where id = $1", [challenge, days]);
      await sql("select private.delete_old_screenshots()");
      return sql("select 1 from public.challenge_screenshots");
    };
    expect(await end(30)).toHaveLength(1);
    expect(await end(31)).toHaveLength(0);
  });

  it("hides a draft", async () => {
    const challenge = await createChallenge(-1, 1, { published: false });
    const user = await createUser();
    expect(await as(user, () => sql("select id from public.challenges"))).toEqual([]);
    await expect(join(challenge, user)).rejects.toThrow(/row-level security/);
  });
});

describe("the lucky draw", () => {
  it("can be worked out again by anyone from the published seed", async () => {
    const challenge = await createChallenge(-20, 5, { value: 5, prizes: 2 });
    const admin = await createUser({ role: "admin" });
    const { seed_hash } = await one<{ seed_hash: string }>("select seed_hash from public.challenges where id = $1", [challenge]);
    expect(await one("select seed from public.challenges where id = $1", [challenge])).toEqual({ seed: null });
    for (let i = 0; i < 6; i++) {
      const user = await createUser();
      await join(challenge, user);
      await log(challenge, user, { km: i === 0 ? 2 : 6, seconds: 3000, sure: true });
    }
    const draw = () => as(admin, () => sql("select public.run_lucky_draw($1)", [challenge]));
    await expect(draw()).rejects.toThrow(/draw_too_early/);
    await sql("update public.challenges set ends_on = private.today() - 4 where id = $1", [challenge]);
    const runner = await createUser();
    await expect(as(runner, () => sql("select public.run_lucky_draw($1)", [challenge]))).rejects.toThrow(/admin_only/);
    await sql("update public.challenge_runs set status = 'pending' where ctid = (select ctid from public.challenge_runs limit 1)");
    await expect(draw()).rejects.toThrow(/runs_are_waiting/);
    await sql("update public.challenge_runs set status = 'approved'");
    await draw();
    await expect(draw()).rejects.toThrow(/already_drawn/);

    const { seed } = await as(null, () => one<{ seed: string }>("select seed from public.challenges where id = $1", [challenge]));
    const tickets = (await as(null, () => sql<{ ticket: string }>("select ticket from public.challenge_tickets where challenge_id = $1", [challenge]))).map(({ ticket }) => ticket);
    const winners = (await as(null, () => sql<{ ticket: string }>("select ticket from public.challenge_winners where challenge_id = $1 order by place", [challenge]))).map(({ ticket }) => ticket);
    expect(tickets).toHaveLength(5);
    expect(winners).toHaveLength(2);
    expect(isSameSeed(seed, seed_hash)).toBe(true);
    expect(isSameSeed("another", seed_hash)).toBe(false);
    expect(drawWinners(seed, tickets, 2)).toEqual(winners);
    await expect(as(null, () => sql("select user_id from public.challenge_winners"))).rejects.toThrow(/permission denied/);
  });
});

describe("the company league", () => {
  it("gives points for approved results in the season only, and a team has four people", async () => {
    const { id: season } = await one<{ id: string }>("insert into public.seasons (slug, name) values ('s', 'S') returning id");
    const captain = await createUser({ name: "Captain" });
    const { id: team } = await as(captain, () => one<{ id: string }>("select public.create_team($1, 'Acme', 'Fast') as id", [season]));
    await expect(as(captain, () => sql("select public.create_team($1, 'Acme', 'Two')", [season]))).rejects.toThrow(/team_members_one_team/);
    const [{ code }] = await as(captain, () => sql<{ code: string }>("select code from public.list_my_team($1)", [season]));
    for (let i = 0; i < 3; i++) await as(await createUser(), () => sql("select public.join_team($1)", [code]));
    await expect(as(await createUser(), () => sql("select public.join_team($1)", [code]))).rejects.toThrow(/team_is_full/);

    const league = () => as(null, () => sql("select company, people, finishes, points from public.list_league($1)", [season]));
    expect(await league()).toEqual([]);
    await sql("update public.teams set status = 'approved' where id = $1", [team]);
    const [inside, outside] = [await createRace(3), await createRace(4)];
    await sql("insert into public.season_races (season_id, race_id) values ($1, $2)", [season, inside.id]);
    const half = { id: inside.id, distanceId: await createDistance(inside.id, "Half", 21.0975) };
    await createClaim(await createResult(inside), captain);
    await createClaim(await createResult(half), captain);
    await createClaim(await createResult(outside), captain);
    const pending = await createResult(inside);
    await createClaim(pending, captain, "pending");
    expect(await league()).toEqual([{ company: "Acme", people: 4, finishes: 1, points: 31 }]);
    await sql("update public.results set hidden = true where race_id = $1", [inside.id]);
    expect(await league()).toEqual([{ company: "Acme", people: 4, finishes: 0, points: 0 }]);
  });
});

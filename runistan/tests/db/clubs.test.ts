import { describe, expect, it } from "vitest";
import { as, createClub, createUser, createWeeklyRun, one, sessionsOf, sql, withDatabase } from "./harness";

withDatabase();

const lahore = () => one<{ id: string }>("select id from public.cities where slug = 'lahore'");
async function register(userId: string, slug = "new-club", more: object = {}) {
  const club = { slug, name: "New Club", city_id: (await lahore()).id, ...more };
  await as(userId, () => sql("select public.register_club($1)", [JSON.stringify(club)]));
  return (await one<{ id: string }>("select id from public.clubs where slug = $1", [slug])).id;
}
const seen = (userId: string | null, id: string) => as(userId, () => sql("select id from public.clubs where id = $1", [id]));

describe("registering a club", () => {
  it("makes a pending club that only its leader and the admin see", async () => {
    const [leader, other, admin] = [await createUser(), await createUser(), await createUser({ role: "admin" })];
    const id = await register(leader, "new-club", { verified: true, status: "approved" });
    expect(await one("select status, verified from public.clubs where id = $1", [id])).toEqual({ status: "pending", verified: false });
    expect(await one("select role from public.profiles where user_id = $1", [leader])).toEqual({ role: "club_leader" });
    expect([await seen(null, id), await seen(other, id)]).toEqual([[], []]);
    expect(await seen(leader, id)).toHaveLength(1);
    expect(await seen(admin, id)).toHaveLength(1);

    const [session] = await sessionsOf(await createWeeklyRun(id));
    const run = (who: string | null) => as(who, () => sql("select id from public.get_run($1)", [session.id]));
    const list = (who: string | null) =>
      as(who, () => sql("select id from public.list_runs(now(), now() + interval '8 days', 'new-club')"));
    expect([await run(null), await list(null), await run(other)]).toEqual([[], [], []]);
    expect([await run(leader), await list(leader)].map((rows) => rows.length)).toEqual([1, 1]);

    await as(admin, () => sql("update public.clubs set status = 'approved' where id = $1", [id]));
    expect(await seen(null, id)).toHaveLength(1);
    expect(await run(null)).toHaveLength(1);
  });

  it("stops at three clubs that wait, and refuses phone numbers", async () => {
    const leader = await createUser();
    await expect(register(leader, "phone", { about: "Call 0300 1234567" })).rejects.toThrow(/clubs_no_contact/);
    await expect(register(leader, "wa", { website: "https://wa.me/923001234567" })).rejects.toThrow(/clubs_no_contact/);
    for (const slug of ["one", "two", "three"]) await register(leader, slug);
    await expect(register(leader, "four")).rejects.toThrow(/too_many_clubs/);
  });
});

describe("a club leader", () => {
  it("edits only their own club, and never its name, status or tick", async () => {
    const [leader, other] = [await createUser(), await createUser()];
    const id = await createClub({ leader });
    const city = (await lahore()).id;
    const change = JSON.stringify({ name: "Another", about: "We run.", city_id: city, verified: true, status: "rejected" });
    await as(leader, () => sql("select public.save_my_club($1, $2)", [id, change]));
    expect(await one("select name, about, verified, status from public.clubs where id = $1", [id])).toEqual({
      name: "Test Club", about: "We run.", verified: false, status: "approved",
    });
    await expect(as(other, () => sql("select public.save_my_club($1, $2)", [id, change]))).rejects.toThrow(/leaders_only/);
    expect(await as(leader, () => sql("update public.clubs set verified = true returning 1"))).toEqual([]);
  });

  it("adds and edits weekly runs of their own club only", async () => {
    const leader = await createUser();
    const [mine, theirs] = [await createClub({ leader }), await createClub()];
    const add = (club: string) =>
      as(leader, () =>
        sql<{ id: string }>(
          `insert into public.weekly_runs (club_id, title, weekday, start_time, area, meeting_point, run_type)
           values ($1, 'Easy run', 3, '18:00', 'F-9', 'Gate 1', 'road') returning id`, [club]),
      );
    const [{ id }] = await add(mine);
    expect(await sessionsOf(id)).toHaveLength(4);
    await expect(add(theirs)).rejects.toThrow(/row-level security/);
    await expect(as(leader, () => sql("update public.weekly_runs set club_id = $2 where id = $1", [id, theirs]))).rejects.toThrow(/row-level security/);
    const foreign = await createWeeklyRun(theirs);
    expect(await as(leader, () => sql("update public.weekly_runs set title = 'x' where id = $1 returning 1", [foreign]))).toEqual([]);
  });
});

describe("club members", () => {
  it("ask first, and only a leader says yes or sees the names", async () => {
    const [leader, runner, other] = [await createUser(), await createUser({ name: "Sana" }), await createUser()];
    const club = await createClub({ leader });
    await as(runner, () => sql("insert into public.club_members (club_id, user_id) values ($1, $2)", [club, runner]));
    await expect(as(other, () => sql("insert into public.club_members (club_id, user_id) values ($1, $2)", [club, runner]))).rejects.toThrow();
    expect(await as(runner, () => sql("update public.club_members set status = 'member' returning 1"))).toEqual([]);
    expect(await one("select public.count_club_members($1) as n", [club])).toEqual({ n: 1 });
    expect(await as(runner, () => sql("select * from public.list_club_members($1)", [club]))).toEqual([]);

    const list = await as(leader, () => sql("select * from public.list_club_members($1)", [club]));
    expect(list[0]).toMatchObject({ display_name: "Sana", status: "pending", handle: null });
    await as(leader, () => sql("update public.club_members set status = 'member' where user_id = $1", [runner]));
    expect(await one("select public.count_club_members($1) as n", [club])).toEqual({ n: 2 });
    await as(leader, () => sql("delete from public.club_members where user_id = $1", [runner]));
    expect(await one("select public.count_club_members($1) as n", [club])).toEqual({ n: 1 });
  });

  it("tell the leaders their level, a message and the city that the form named, and nobody else", async () => {
    const [leader, adult, minor, older, other] = [await createUser(), await createUser(), await createUser(), await createUser(), await createUser()];
    const club = await createClub({ leader });
    await sql("update public.profiles set city_id = (select id from public.cities where slug = 'lahore'), is_adult = user_id <> $1 where user_id = any($2)", [minor, [adult, minor, older]]);
    const ask = (who: string, message: string) =>
      as(who, () =>
        sql("insert into public.club_members (club_id, user_id, level, message, show_city) values ($1, $2, 'beginner', $3, true)", [club, who, message]));
    await expect(ask(adult, "Call me on 0300 1234567")).rejects.toThrow(/club_members_no_contact/);
    await expect(ask(adult, "Write to me@example.com")).rejects.toThrow(/club_members_no_contact/);
    await ask(adult, "I run 5 km on Sundays");
    await ask(minor, "I am new");
    // A request from before the form asked anything.
    await as(older, () => sql("insert into public.club_members (club_id, user_id) values ($1, $2)", [club, older]));

    const list = await as(leader, () => sql<{ user_id: string }>("select * from public.list_club_members($1)", [club]));
    const row = (id: string) => list.find(({ user_id }) => user_id === id);
    expect(row(adult)).toMatchObject({ level: "beginner", message: "I run 5 km on Sundays", city_slug: "lahore" });
    expect(row(minor)).toMatchObject({ message: "I am new", city_slug: null });
    expect(row(older)).toMatchObject({ level: null, message: null, city_slug: null });
    expect(await as(other, () => sql("select * from public.list_club_members($1)", [club]))).toEqual([]);
    expect(await as(other, () => sql("select message from public.club_members where club_id = $1", [club]))).toEqual([]);
    const [{ data }] = await as(adult, () => sql<{ data: unknown }>("select public.get_my_data() as data"));
    expect(JSON.stringify(data)).toContain("I run 5 km on Sundays");
  });

  it("can become leaders, but a club keeps at least one", async () => {
    const [leader, runner] = [await createUser(), await createUser()];
    const club = await createClub({ leader });
    const set = (who: string, whom: string, on: boolean) => as(who, () => sql("select public.set_club_leader($1, $2, $3)", [club, whom, on]));
    await expect(set(leader, runner, true)).rejects.toThrow(/not_a_member/);
    await sql("insert into public.club_members (club_id, user_id, status) values ($1, $2, 'member')", [club, runner]);
    await expect(set(runner, runner, true)).rejects.toThrow(/leaders_only/);
    await expect(set(leader, leader, false)).rejects.toThrow(/last_leader/);
    await set(leader, runner, true);
    expect(await as(leader, () => sql("delete from public.club_members where user_id = $1 returning 1", [runner]))).toEqual([]);
    await set(runner, leader, false);
    await expect(set(leader, runner, false)).rejects.toThrow(/leaders_only/);
  });
});

describe("a club without a leader on the site", () => {
  it("is known to everyone, and says nothing about who leads a club", async () => {
    const leader = await createUser();
    const has = (who: string | null, slug: string) => as(who, () => one("select public.club_has_leader($1) as yes", [slug]));
    const slugOf = async (id: string) => (await one<{ slug: string }>("select slug from public.clubs where id = $1", [id])).slug;
    const id = await createClub();
    const slug = await slugOf(id);
    expect(await has(null, slug)).toEqual({ yes: false });
    await sql("insert into public.club_leaders (club_id, user_id) values ($1, $2)", [id, leader]);
    expect(await has(null, slug)).toEqual({ yes: true });
    // A club that waits for the admin stays unknown.
    await sql("update public.clubs set status = 'pending' where id = $1", [id]);
    expect(await has(null, slug)).toEqual({ yes: false });
  });
});

describe("the runs of one person", () => {
  it("are only their own, with the cancelled ones, and keep a hidden place hidden", async () => {
    const [me, other] = [await createUser(), await createUser()];
    const [open, women] = [await createWeeklyRun(await createClub()), await createWeeklyRun(await createClub({ womenOnly: true }))];
    const [first] = await sessionsOf(open);
    const [asked] = await sessionsOf(women);
    const mine = (who: string) =>
      as(who, () => sql("select id, status, my_status, meeting_point from public.list_my_runs() order by my_status"));
    await as(me, () => sql("insert into public.rsvps (session_id, user_id) values ($1, $3), ($2, $3)", [first.id, asked.id, me]));

    expect(await mine(other)).toEqual([]);
    expect(await mine(me)).toMatchObject([
      { id: first.id, my_status: "coming" },
      { id: asked.id, my_status: "waiting_for_approval", meeting_point: null },
    ]);
    // The club stops the weekly run. Someone who said yes still gets to know.
    await sql("update public.weekly_runs set active = false where id = $1", [open]);
    expect(await mine(me)).toMatchObject([{ id: first.id, status: "cancelled" }, { id: asked.id }]);
    await sql("update public.run_sessions set starts_at = now() - interval '3 hours' where id = $1", [first.id]);
    expect(await mine(me)).toMatchObject([{ id: asked.id }]);
    await expect(as(null, () => sql("select * from public.list_my_runs()"))).rejects.toThrow(/permission denied/);
  });
});

describe("QR attendance", () => {
  it("counts with a fresh code, and not with an old or a wrong one", async () => {
    const [leader, runner] = [await createUser(), await createUser()];
    const [session] = await sessionsOf(await createWeeklyRun(await createClub({ leader })));
    const code = () => as(leader, () => one<{ code: string | null }>("select public.get_attendance_code($1) as code", [session.id]));
    const checkIn = (text: string) => as(runner, () => sql("select public.check_in($1, $2)", [session.id, text]));
    expect(await code()).toEqual({ code: null });
    await expect(checkIn("x")).rejects.toThrow(/attendance_is_closed/);

    await sql("update public.run_sessions set starts_at = now() where id = $1", [session.id]);
    await expect(as(runner, () => sql("select public.get_attendance_code($1)", [session.id]))).rejects.toThrow(/leaders_only/);
    const fresh = (await code()).code!;
    await expect(checkIn("000000000000")).rejects.toThrow(/code_is_old/);
    const at = (seconds: number) =>
      one<{ code: string }>("select private.attendance_code($1, clock_timestamp() + $2 * interval '1 second') as code", [session.id, seconds]);
    expect((await at(30)).code).not.toBe(fresh);
    await expect(checkIn((await at(-90)).code)).rejects.toThrow(/code_is_old/);
    await checkIn(fresh);
    await checkIn(fresh);
    expect(await as(leader, () => sql("select display_name from public.list_attendance($1)", [session.id]))).toHaveLength(1);
    expect(await as(runner, () => sql("select * from public.list_attendance($1)", [session.id]))).toEqual([]);
  });
});

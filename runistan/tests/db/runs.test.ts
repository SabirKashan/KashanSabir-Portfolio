import { describe, expect, it } from "vitest";
import { as, createClub, createUser, createWeeklyRun, handleOf, one, sessionsOf, sql, withDatabase } from "./harness";

withDatabase();

const WEEK = 7 * 24 * 60 * 60 * 1000;
const join = (sessionId: string, userId: string) =>
  sql("insert into public.rsvps (session_id, user_id) values ($1, $2)", [sessionId, userId]);

interface RunCard {
  status: string;
  note: string | null;
  area: string;
  meeting_point: string | null;
  map_url: string | null;
  place_hidden: boolean;
  coming_count: number;
  my_status: string | null;
  can_manage: boolean;
}
const card = (viewer: string | null, sessionId: string) =>
  as(viewer, () => one<RunCard>("select * from public.get_run($1)", [sessionId]));

describe("weekly runs create dated sessions for the next 4 weeks", () => {
  it("makes 4 dates, a week apart, at the start time in Pakistan", async () => {
    const run = await createWeeklyRun(await createClub());
    const sessions = await sessionsOf(run);
    expect(sessions).toHaveLength(4);
    for (let i = 1; i < 4; i++) {
      expect(sessions[i].starts_at.getTime() - sessions[i - 1].starts_at.getTime()).toBe(WEEK);
    }
    expect(sessions[0].starts_at.toISOString()).toMatch(/T07:00:00/); // 12:00 in Pakistan
  });

  it("adds only what is missing when the list is read, also for a visitor", async () => {
    const run = await createWeeklyRun(await createClub());
    await sql("delete from public.run_sessions where id = $1", [(await sessionsOf(run))[3].id]);
    const read = () => sql("select 1 from public.list_runs(now(), now() + interval '28 days')");
    await as(null, read);
    await as(null, read);
    expect(await sessionsOf(run)).toHaveLength(4);
  });
});

describe("a leader can edit or cancel one date without touching the others", () => {
  it("cancels this week and leaves next week unchanged", async () => {
    const leader = await createUser();
    const run = await createWeeklyRun(await createClub({ leader }));
    const before = await sessionsOf(run);
    await as(leader, () => sql("update public.run_sessions set status = 'cancelled', note = 'Rain' where id = $1", [before[0].id]));

    const after = await sessionsOf(run);
    expect(after[0]).toMatchObject({ status: "cancelled", note: "Rain" });
    expect(after.slice(1)).toEqual(before.slice(1));
    expect((await card(null, before[0].id)).status).toBe("cancelled");
    expect((await card(null, before[1].id)).status).toBe("scheduled");
  });

  it("moves one date and leaves the others, and never adds a second run in that week", async () => {
    const leader = await createUser();
    const run = await createWeeklyRun(await createClub({ leader }));
    const before = await sessionsOf(run);
    await as(leader, () =>
      sql("update public.run_sessions set starts_at = starts_at + interval '1 day', meeting_point = 'Other Gate' where id = $1", [before[1].id]),
    );
    await as(null, () => sql("select 1 from public.list_runs(now(), now() + interval '28 days')"));

    const after = await sessionsOf(run);
    expect(after).toHaveLength(4);
    expect(after[1]).toMatchObject({ id: before[1].id, meeting_point: "Other Gate", edited: true });
    expect([after[0], after[2], after[3]]).toEqual([before[0], before[2], before[3]]);
    // The usual map belongs to the usual place, so it is not shown for the new place.
    expect(await card(null, before[1].id)).toMatchObject({ meeting_point: "Other Gate", map_url: null });
  });

  it("keeps an edited date when the weekly run changes, and moves the rest", async () => {
    const [leader, admin] = [await createUser(), await createUser({ role: "admin" })];
    const run = await createWeeklyRun(await createClub({ leader }));
    const before = await sessionsOf(run);
    await as(leader, () => sql("update public.run_sessions set note = 'Bring lights' where id = $1", [before[1].id]));
    await as(admin, () => sql("update public.weekly_runs set start_time = '13:30' where id = $1", [run]));

    const times = (await sessionsOf(run)).map((session) => session.starts_at.toISOString().slice(11, 16));
    expect(times).toEqual(["08:30", "07:00", "08:30", "08:30"]);
  });

  it("is only for leaders of that club", async () => {
    const [runner, otherLeader] = [await createUser(), await createUser()];
    await createClub({ leader: otherLeader });
    const run = await createWeeklyRun(await createClub());
    const before = await sessionsOf(run);
    for (const person of [runner, otherLeader]) {
      await as(person, () => sql("update public.run_sessions set status = 'cancelled'"));
    }
    expect(await sessionsOf(run)).toEqual(before);
    await expect(as(null, () => sql("update public.run_sessions set status = 'cancelled'"))).rejects.toThrow(/permission denied/);
  });

  it("cancels the coming dates when the admin stops the weekly run", async () => {
    const admin = await createUser({ role: "admin" });
    const run = await createWeeklyRun(await createClub());
    const [first] = await sessionsOf(run);
    await as(admin, () => sql("update public.weekly_runs set active = false where id = $1", [run]));
    expect((await card(null, first.id)).status).toBe("cancelled");
    expect(await as(null, () => sql("select 1 from public.list_runs(now(), now() + interval '28 days') where weekly_run_id = $1", [run]))).toEqual([]);

    await as(admin, () => sql("update public.weekly_runs set active = true where id = $1", [run]));
    expect((await card(null, first.id)).status).toBe("scheduled");
  });
});

describe("I'm coming", () => {
  it("counts people for everyone, but shows names only to people who are also coming", async () => {
    const [ayesha, bilal, reader] = [
      await createUser({ name: "Ayesha", adult: true, isPublic: true }),
      await createUser({ name: "Bilal" }),
      await createUser({ name: "Reader" }),
    ];
    const [session] = await sessionsOf(await createWeeklyRun(await createClub()));
    await as(ayesha, () => join(session.id, ayesha));
    await as(bilal, () => join(session.id, bilal));
    const names = (viewer: string) =>
      as(viewer, () => sql<{ display_name: string; handle: string | null }>("select display_name, handle from public.list_people_coming($1)", [session.id]));

    expect((await card(null, session.id)).coming_count).toBe(2);
    expect(await names(reader)).toEqual([]);
    // Both joined in the same transaction, so their order is not fixed here.
    const seen = new Map((await names(bilal)).map((person) => [person.display_name, person.handle]));
    expect([...seen.keys()].sort()).toEqual(["Ayesha", "Bilal"]);
    expect(seen.get("Ayesha")).toBe(await handleOf(ayesha)); // public profile
    expect(seen.get("Bilal")).toBeNull(); // private profile
    await expect(as(null, () => sql("select * from public.list_people_coming($1)", [session.id]))).rejects.toThrow(/permission denied/);
  });

  it("counts a runner under 18 but does not name them to others", async () => {
    const [adult, young] = [await createUser({ name: "Adult", adult: true }), await createUser({ name: "Young", adult: false })];
    const [session] = await sessionsOf(await createWeeklyRun(await createClub()));
    await as(adult, () => join(session.id, adult));
    await as(young, () => join(session.id, young));
    const people = await as(adult, () =>
      sql<{ display_name: string | null; is_me: boolean }>("select display_name, is_me from public.list_people_coming($1)", [session.id]),
    );
    expect(people).toHaveLength(2);
    expect(people).toContainEqual({ display_name: "Adult", is_me: true });
    expect(people).toContainEqual({ display_name: null, is_me: false });
  });

  it("closes when the run is cancelled or has started", async () => {
    const runner = await createUser();
    const [first, second] = await sessionsOf(await createWeeklyRun(await createClub()));
    await sql("update public.run_sessions set status = 'cancelled' where id = $1", [first.id]);
    await sql("update public.run_sessions set starts_at = now() - interval '1 minute' where id = $1", [second.id]);
    await expect(as(runner, () => join(first.id, runner))).rejects.toThrow(/run_is_closed/);
    await expect(as(runner, () => join(second.id, runner))).rejects.toThrow(/run_is_closed/);
  });

  it("lets a runner leave again", async () => {
    const runner = await createUser();
    const [session] = await sessionsOf(await createWeeklyRun(await createClub()));
    await as(runner, () => join(session.id, runner));
    await as(runner, () => sql("delete from public.rsvps where session_id = $1", [session.id]));
    expect((await card(runner, session.id)).coming_count).toBe(0);
  });
});

describe("a women-only run hides the exact meeting point until the leader approves", () => {
  async function setup() {
    const leader = await createUser({ name: "Leader" });
    const runner = await createUser({ name: "Runner" });
    const run = await createWeeklyRun(await createClub({ leader }), { womenOnly: true });
    const [session] = await sessionsOf(run);
    await sql("update public.run_sessions set note = 'Meet behind gate 4' where id = $1", [session.id]);
    return { leader, runner, run, session };
  }
  const hidden = { area: "Test Area", meeting_point: null, map_url: null, note: null, place_hidden: true };
  const shown = { meeting_point: "Secret Gate 4", map_url: "https://maps.example.test/gate-4", note: "Meet behind gate 4", place_hidden: false };

  it("shows the area to everyone, and the place only after approval", async () => {
    const { leader, runner, session } = await setup();
    expect(await card(null, session.id)).toMatchObject(hidden);
    expect(await card(runner, session.id)).toMatchObject(hidden);

    await as(runner, () => join(session.id, runner));
    expect(await card(runner, session.id)).toMatchObject({ ...hidden, my_status: "waiting_for_approval", coming_count: 0 });

    await as(leader, () => sql("update public.rsvps set status = 'approved' where session_id = $1 and user_id = $2", [session.id, runner]));
    expect(await card(runner, session.id)).toMatchObject({ ...shown, my_status: "approved", coming_count: 1 });
    expect(await card(null, session.id)).toMatchObject(hidden);
    expect(await card(leader, session.id)).toMatchObject({ ...shown, can_manage: true });
  });

  it("shows the names of the others only after approval", async () => {
    const { leader, runner, session } = await setup();
    const names = (viewer: string) =>
      as(viewer, () => sql("select display_name from public.list_people_coming($1) order by display_name", [session.id]));
    await as(leader, () => join(session.id, leader));
    await as(runner, () => join(session.id, runner));
    expect(await names(runner)).toEqual([]);

    await as(leader, () => sql("update public.rsvps set status = 'approved' where user_id = $1", [runner]));
    expect(await names(runner)).toEqual([{ display_name: "Leader" }, { display_name: "Runner" }]);
  });

  it("hides the place in the list and in the tables too", async () => {
    const { runner, run } = await setup();
    for (const viewer of [null, runner]) {
      const rows = await as(viewer, () =>
        sql<RunCard>("select * from public.list_runs(now(), now() + interval '28 days') where weekly_run_id = $1", [run]),
      );
      expect(rows).toHaveLength(4);
      for (const row of rows) expect(row).toMatchObject({ meeting_point: null, map_url: null, note: null });
    }
    expect(await as(runner, () => sql("select * from public.weekly_runs"))).toEqual([]);
    expect(await as(runner, () => sql("select * from public.run_sessions"))).toEqual([]);
    await expect(as(null, () => sql("select * from public.weekly_runs"))).rejects.toThrow(/permission denied/);
  });

  it("does not let a runner approve themselves, or pick a status", async () => {
    const { runner, session } = await setup();
    await expect(
      as(runner, () => sql("insert into public.rsvps (session_id, user_id, status) values ($1, $2, 'approved')", [session.id, runner])),
    ).rejects.toThrow(/permission denied/);
    await as(runner, () => join(session.id, runner));
    await as(runner, () => sql("update public.rsvps set status = 'approved'"));
    expect(await card(runner, session.id)).toMatchObject(hidden);
  });

  it("does not let the leader of another club approve, or read the requests", async () => {
    const { leader, runner, session } = await setup();
    const stranger = await createUser();
    await createClub({ leader: stranger });
    await as(runner, () => join(session.id, runner));
    await as(stranger, () => sql("update public.rsvps set status = 'approved'"));
    expect(await card(runner, session.id)).toMatchObject(hidden);

    const requests = (viewer: string) => as(viewer, () => sql("select display_name, status from public.list_run_requests($1)", [session.id]));
    expect(await requests(stranger)).toEqual([]);
    expect(await requests(leader)).toEqual([{ display_name: "Runner", status: "waiting_for_approval" }]);
  });

  it("keeps a declined runner out for good", async () => {
    const { leader, runner, session } = await setup();
    await as(runner, () => join(session.id, runner));
    await as(leader, () => sql("update public.rsvps set status = 'declined'"));
    await as(runner, () => sql("delete from public.rsvps"));
    expect(await card(runner, session.id)).toMatchObject({ ...hidden, my_status: "declined" });
    await expect(as(runner, () => join(session.id, runner))).rejects.toThrow(/duplicate key/);
  });

  it("covers every run of a women-only club", async () => {
    const run = await createWeeklyRun(await createClub({ womenOnly: true }));
    const [session] = await sessionsOf(run);
    expect(await card(null, session.id)).toMatchObject({ meeting_point: null, map_url: null, place_hidden: true, women_only: true });
  });

  it("asks people who already joined to wait when the whole club becomes women only", async () => {
    const [admin, runner] = [await createUser({ role: "admin" }), await createUser()];
    const club = await createClub();
    const [session] = await sessionsOf(await createWeeklyRun(club));
    await as(runner, () => join(session.id, runner));
    await as(admin, () => sql("update public.clubs set women_only = true where id = $1", [club]));
    expect(await card(runner, session.id)).toMatchObject({ my_status: "waiting_for_approval", meeting_point: null, coming_count: 0 });
  });

  it("asks people who already joined to wait when a run becomes women only", async () => {
    const [admin, runner] = [await createUser({ role: "admin" }), await createUser()];
    const run = await createWeeklyRun(await createClub());
    const [session] = await sessionsOf(run);
    await as(runner, () => join(session.id, runner));
    await as(admin, () => sql("update public.weekly_runs set women_only = true where id = $1", [run]));
    expect(await card(runner, session.id)).toMatchObject({ my_status: "waiting_for_approval", meeting_point: null });
  });
});

import { describe, expect, it } from "vitest";
import {
  as,
  createClaim,
  createClub,
  createRace,
  createResult,
  createUser,
  createWeeklyRun,
  one,
  sessionsOf,
  sql,
  withDatabase,
} from "./harness";

withDatabase();

describe("row level security", () => {
  it("is on for every table", async () => {
    const tables = await sql<{ name: string; rls: boolean }>(
      `select c.relname as name, c.relrowsecurity as rls
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind in ('r', 'p')`,
    );
    expect(tables.length).toBe(29);
    expect(tables.filter((table) => !table.rls)).toEqual([]);
  });

  it("lets a visitor without an account read only the open tables", async () => {
    const readable = await sql<{ name: string }>(
      `select c.relname as name
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind in ('r', 'v', 'm', 'p')
         and has_any_column_privilege('anon', c.oid, 'select')
       order by 1`,
    );
    expect(readable.map((table) => table.name)).toEqual([
      "challenge_logos", "challenge_tickets", "challenge_winners", "challenges", "cities", "clubs",
      "race_distances", "races", "season_races", "seasons",
    ]);
  });

  it("lets a visitor without an account write only a request to hide a result", async () => {
    const writable = await sql<{ name: string }>(
      `select c.relname as name
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r'
         and (has_any_column_privilege('anon', c.oid, 'insert, update') or has_table_privilege('anon', c.oid, 'delete, truncate'))`,
    );
    expect(writable.map((table) => table.name)).toEqual(["hide_requests"]);
  });

  it("opens only the functions that the app calls", async () => {
    const callable = async (role: string) =>
      (
        await sql<{ name: string }>(
          `select p.proname as name
           from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and has_function_privilege($1, p.oid, 'execute')
           order by 1`,
          [role],
        )
      ).map((row) => row.name);

    const open = [
      "club_has_leader",
      "count_challenge_members",
      "count_club_members",
      "get_challenge_report",
      "get_profile",
      "get_race_review_summary",
      "get_result",
      "get_run",
      "get_team_invite",
      "list_leaderboard",
      "list_league",
      "list_loaded_results",
      "list_profile_results",
      "list_race_results",
      "list_race_reviews",
      "list_runs",
      "search_results",
    ];
    expect(await callable("anon")).toEqual(open);
    expect(await callable("authenticated")).toEqual(
      [
        ...open,
        "can_review_race",
        "check_in",
        "create_team",
        "decide_challenge_run",
        "decide_review",
        "delete_my_account",
        "get_attendance_code",
        "get_my_challenge_score",
        "get_my_data",
        "join_team",
        "list_attendance",
        "list_club_members",
        "list_my_runs",
        "list_my_team",
        "log_challenge_run",
        "register_club",
        "run_lucky_draw",
        "save_my_club",
        "set_club_leader",
        "start_reading",
        "list_people_coming",
        "list_run_requests",
        "save_race",
      ].sort(),
    );
  });

  it("keeps the private schema closed", async () => {
    const user = await createUser();
    await expect(as(user, () => sql("select private.is_admin()"))).rejects.toThrow(/permission denied/);
    await expect(as(user, () => sql("select * from private.result_cards"))).rejects.toThrow(/permission denied/);
  });
});

describe("a user can change only their own rows", () => {
  it("covers profiles", async () => {
    const me = await createUser({ name: "Me" });
    const other = await createUser({ name: "Other", adult: true, isPublic: true });
    // The table holds the answer about the age, so nobody reads the row of someone else.
    expect(await as(me, () => sql("select user_id from public.profiles"))).toEqual([{ user_id: me }]);
    await as(me, () => sql("update public.profiles set display_name = 'New name'"));

    expect(await one("select display_name from public.profiles where user_id = $1", [me])).toEqual({ display_name: "New name" });
    expect(await one("select display_name from public.profiles where user_id = $1", [other])).toEqual({ display_name: "Other" });
    await expect(as(me, () => sql("update public.profiles set user_id = $1", [other]))).rejects.toThrow(/permission denied/);
    await expect(as(me, () => sql("delete from public.profiles"))).rejects.toThrow(/permission denied/);
    await expect(
      as(me, () => sql("insert into public.profiles (user_id, handle) values (gen_random_uuid(), 'someone-else')")),
    ).rejects.toThrow(/permission denied/);
  });

  it("covers run answers, result claims, club claims and reviews", async () => {
    const me = await createUser();
    const other = await createUser();
    const club = await createClub();
    const [session] = await sessionsOf(await createWeeklyRun(club));
    const race = await createRace(3);
    const theirResult = await createResult(race);
    const freeResult = await createResult(race);
    await createClaim(theirResult, other);
    await sql("insert into public.rsvps (session_id, user_id) values ($1, $2)", [session.id, other]);
    await sql("insert into public.club_claims (club_id, user_id, message) values ($1, $2, 'I lead it')", [club, other]);
    await sql(
      "insert into public.race_reviews (race_id, user_id, course, water, timing, medal, value) values ($1, $2, 5, 5, 5, 5, 5)",
      [race.id, other],
    );

    // Reading, changing and deleting someone else's rows does nothing, because the rows are not there for me.
    for (const table of ["rsvps", "result_claims", "club_claims", "race_reviews"]) {
      expect(await as(me, () => sql(`select * from public.${table}`)), table).toEqual([]);
      await as(me, () => sql(`delete from public.${table}`));
      expect(await sql(`select 1 from public.${table} where user_id = $1`, [other]), table).toHaveLength(1);
    }
    await as(me, () => sql("update public.race_reviews set course = 1"));
    expect(await one("select course from public.race_reviews where user_id = $1", [other])).toEqual({ course: 5 });
    await as(me, () => sql("update public.result_claims set status = 'rejected'"));
    expect(await one("select status from public.result_claims where user_id = $1", [other])).toEqual({ status: "approved" });

    // Adding a row in someone else's name is refused.
    await expect(
      as(me, () => sql("insert into public.rsvps (session_id, user_id) values ($1, $2)", [session.id, other])),
    ).rejects.toThrow(/row-level security|duplicate key/);
    await expect(
      as(me, () => sql("insert into public.result_claims (result_id, user_id) values ($1, $2)", [freeResult, other])),
    ).rejects.toThrow(/row-level security/);
    await expect(
      as(me, () => sql("insert into public.club_claims (club_id, user_id, message) values ($1, $2, 'x')", [club, other])),
    ).rejects.toThrow(/row-level security|duplicate key/);
  });

  it("keeps races, runs, clubs and results for the admin", async () => {
    const me = await createUser();
    const race = await createRace(3);
    await createWeeklyRun(await createClub());
    await createResult(race);

    for (const [table, change] of [
      ["races", "name = 'Changed'"],
      ["race_distances", "label = 'Changed'"],
      ["clubs", "verified = true"],
      ["weekly_runs", "title = 'Changed'"],
      ["run_sessions", "note = 'Changed'"],
      ["results", "name = 'Changed'"],
    ]) {
      const changed = await as(me, () => sql(`update public.${table} set ${change} returning 1`));
      expect(changed, table).toEqual([]);
    }
    await expect(
      as(me, () =>
        sql("insert into public.results (race_id, race_distance_id, bib, name, chip_seconds) values ($1, $2, '1', 'Me', 1)", [
          race.id,
          race.distanceId,
        ]),
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      as(me, () =>
        sql(
          `insert into public.clubs (slug, name, city_id)
           values ('my-club', 'My club', (select id from public.cities where slug = 'lahore'))`,
        ),
      ),
    ).rejects.toThrow(/row-level security/);
  });
});

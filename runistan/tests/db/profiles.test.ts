import { describe, expect, it } from "vitest";
import {
  as,
  attempt,
  createClaim,
  createClub,
  createRace,
  createResult,
  createUser,
  createWeeklyRun,
  handleOf,
  one,
  sessionsOf,
  sql,
  withDatabase,
} from "./harness";

withDatabase();

const profile = (viewer: string | null, handle: string) =>
  as(viewer, () => sql<Record<string, unknown>>("select * from public.get_profile($1)", [handle]));

describe("a profile is private until the runner makes it public", () => {
  it("starts private, with a handle that says nothing about the person", async () => {
    const { id } = await one<{ id: string }>("insert into auth.users (id, email) values (gen_random_uuid(), 'secret.name@example.test') returning id");
    const row = await one<Record<string, unknown>>("select * from public.profiles where user_id = $1", [id]);
    expect(row).toMatchObject({ display_name: null, is_adult: null, is_public: false, role: "runner" });
    expect(row.handle).toMatch(/^runner-[0-9a-f]{10}$/);
  });

  it("answers the same for a private handle and a handle that does not exist", async () => {
    const [owner, stranger] = [await createUser({ adult: true }), await createUser()];
    const handle = await handleOf(owner);
    expect(await profile(null, handle)).toEqual([]);
    expect(await profile(stranger, handle)).toEqual([]);
    expect(await profile(null, "nobody-here")).toEqual([]);
    expect(await profile(owner, handle)).toMatchObject([{ is_me: true, is_public: false }]);
  });

  it("shows only safe fields once it is public", async () => {
    const owner = await createUser({ name: "Sana", adult: true });
    await as(owner, () => sql("update public.profiles set is_public = true"));
    const [row] = await profile(null, await handleOf(owner));
    expect(Object.keys(row).sort()).toEqual(["city_slug", "club_name", "club_slug", "display_name", "handle", "is_me", "is_public"]);
  });
});

describe("people under 18 cannot have a public profile", () => {
  it("refuses a public profile for a no and for no answer", async () => {
    for (const adult of [false, null]) {
      const user = await createUser({ adult });
      await expect(as(user, () => sql("update public.profiles set is_public = true"))).rejects.toThrow(/profiles_public_needs_adult/);
      await expect(attempt("update public.profiles set is_public = true where user_id = $1", [user])).rejects.toThrow(/profiles_public_needs_adult/);
    }
  });

  it("refuses to turn a public profile into one of a person under 18", async () => {
    const user = await createUser({ adult: true, isPublic: true });
    await expect(as(user, () => sql("update public.profiles set is_adult = false"))).rejects.toThrow(/profiles_public_needs_adult/);
    await as(user, () => sql("update public.profiles set is_adult = false, is_public = false"));
  });

  it("stores only yes or no", async () => {
    const [column] = await sql("select data_type from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'is_adult'");
    expect(column).toEqual({ data_type: "boolean" });
  });
});

describe("roles", () => {
  it("cannot be changed by the person", async () => {
    const user = await createUser();
    await expect(as(user, () => sql("update public.profiles set role = 'admin'"))).rejects.toThrow(/permission denied/);
  });

  it("follow club claims: approved makes a leader, rejected takes it back", async () => {
    const [admin, user] = [await createUser({ role: "admin" }), await createUser()];
    const club = await createClub();
    const role = async () => (await one<{ role: string }>("select role from public.profiles where user_id = $1", [user])).role;
    await as(user, () => sql("insert into public.club_claims (club_id, user_id, message) values ($1, $2, 'I plan the runs')", [club, user]));
    await as(user, () => sql("update public.club_claims set status = 'approved'"));
    expect(await role()).toBe("runner");

    await as(admin, () => sql("update public.club_claims set status = 'approved'"));
    expect(await role()).toBe("club_leader");
    expect(await sql("select 1 from public.club_leaders where club_id = $1 and user_id = $2", [club, user])).toHaveLength(1);

    await as(admin, () => sql("update public.club_claims set status = 'rejected'"));
    expect(await role()).toBe("runner");
    expect(await sql("select 1 from public.club_leaders where club_id = $1", [club])).toEqual([]);
  });
});

describe("phone numbers and emails", () => {
  it("are refused in a name, in any common way to write them", async () => {
    const user = await createUser();
    for (const name of [
      "Ali 0300 1234567",
      "Ali 0300-1234567",
      "Ali 03001234567",
      "Ali +92 300 1234567",
      "Ali 923001234567",
      "Ali 0092 300 1234567",
      "Ali 051-1234567",
      "علی ۰۳۰۰۱۲۳۴۵۶۷",
      "ali.khan@example.com",
    ]) {
      await expect(as(user, () => sql("update public.profiles set display_name = $1", [name])), name).rejects.toThrow(/profiles_name_no_contact/);
    }
    for (const name of ["Ali Khan", "Ali 5K 2027", "Runner 100200", "علی خان", "10K in 49:30"]) {
      await as(user, () => sql("update public.profiles set display_name = $1", [name]));
    }
  });

  it("are not a column that other users can read", async () => {
    const columns = await sql<{ table_name: string; column_name: string }>(
      `select table_name, column_name from information_schema.columns
       where table_schema = 'public' and (column_name ~* 'phone|mobile|email|cnic|blood|address|medical|birth')`,
    );
    // The one email is what a person writes when they ask to hide a result. Only the admin reads it.
    expect(columns).toEqual([{ table_name: "hide_requests", column_name: "contact_email" }]);
  });
});

describe("deleting an account", () => {
  it("removes everything that belongs to the person and nothing else", async () => {
    const [user, other] = [await createUser(), await createUser()];
    const [club, race] = [await createClub({ leader: user }), await createRace(3)];
    const [session] = await sessionsOf(await createWeeklyRun(club));
    const result = await createResult(race);
    await createClaim(result, user);
    await as(user, () => sql("insert into public.rsvps (session_id, user_id) values ($1, $2)", [session.id, user]));
    await as(user, () =>
      sql("insert into public.race_reviews (race_id, user_id, course, water, timing, medal, value) values ($1, $2, 4, 4, 4, 4, 4)", [race.id, user]),
    );

    await as(user, () => sql("select public.delete_my_account()"));
    expect(await sql("select 1 from auth.users where id = $1", [user])).toEqual([]);
    for (const table of ["profiles", "club_leaders", "rsvps", "result_claims", "race_reviews"]) {
      expect(await sql(`select 1 from public.${table} where user_id = $1`, [user]), table).toEqual([]);
    }
    expect(await sql("select 1 from public.results where id = $1", [result])).toHaveLength(1);
    expect(await sql("select 1 from public.profiles where user_id = $1", [other])).toHaveLength(1);
  });

  it("needs a signed-in person", async () => {
    await expect(as(null, () => sql("select public.delete_my_account()"))).rejects.toThrow(/permission denied/);
  });
});

describe("download my data", () => {
  const download = (userId: string | null) =>
    as(userId, () => one<{ data: Record<string, unknown> }>("select public.get_my_data() as data")).then(({ data }) => data);

  it("holds your own rows and nobody else's", async () => {
    const [me, other] = [await createUser({ name: "Sana", adult: true }), await createUser({ name: "Someone Else" })];
    const club = await createClub({ leader: me });
    const [session] = await sessionsOf(await createWeeklyRun(club));
    for (const user of [me, other]) {
      await as(user, () => sql("insert into public.rsvps (session_id, user_id) values ($1, $2)", [session.id, user]));
    }
    const race = await createRace(3);
    await createClaim(await createResult(race, { name: "Sana Tariq", bib: "17" }), me);
    await createClaim(await createResult(race, { name: "Other Runner", bib: "18" }), other);
    for (const [user, text] of [[me, "My own words"], [other, "The words of Someone Else"]]) {
      await sql(
        `insert into public.race_reviews (race_id, user_id, course, water, timing, medal, value, body)
         values ($1, $2, 4, 4, 4, 4, 4, $3)`,
        [race.id, user, text],
      );
      await sql("insert into public.club_claims (club_id, user_id, message) values ($1, $2, $3)", [club, user, text]);
    }

    const data = await download(me);
    expect(data).toMatchObject({
      account: { email: expect.stringContaining("@example.test") },
      profile: { name: "Sana", is_18_or_older: true, is_public: false, role: "club_leader" },
      runs: [{ status: "coming" }],
      results: [{ name: "Sana Tariq", bib: "17", claim: "approved" }],
      reviews: [{ text: "My own words" }],
      club_claims: [{ message: "My own words" }],
    });
    expect(data.clubs_you_lead).toHaveLength(1);
    expect(JSON.stringify(data)).not.toMatch(/Other Runner|Someone Else/);
  });

  it("needs a signed-in person", async () => {
    await expect(download(null)).rejects.toThrow(/permission denied/);
  });
});

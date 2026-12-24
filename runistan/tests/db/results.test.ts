import { describe, expect, it } from "vitest";
import {
  as,
  attempt,
  createClaim,
  createDistance,
  createRace,
  createResult,
  createUser,
  handleOf,
  one,
  sql,
  withDatabase,
} from "./harness";

withDatabase();

const claim = (resultId: string, userId: string) =>
  sql("insert into public.result_claims (result_id, user_id) values ($1, $2)", [resultId, userId]);
const search = (text: string) => sql<{ id: string }>("select id from public.search_results($1)", [text]);

describe("one result can belong to one runner only", () => {
  it("stops a second runner while the first claim is waiting", async () => {
    const [first, second] = [await createUser(), await createUser()];
    const result = await createResult(await createRace(3));
    await as(first, () => claim(result, first));
    await expect(as(second, () => claim(result, second))).rejects.toThrow(/duplicate key/);
  });

  it("stops a second runner after the first claim is approved", async () => {
    const [admin, first, second] = [await createUser({ role: "admin" }), await createUser(), await createUser()];
    const result = await createResult(await createRace(3));
    await as(first, () => claim(result, first));
    await as(admin, () => sql("update public.result_claims set status = 'approved' where result_id = $1", [result]));
    await expect(as(second, () => claim(result, second))).rejects.toThrow(/duplicate key/);
  });

  it("frees the result when the admin rejects the claim, and never lets two claims be approved", async () => {
    const [admin, wrong, right] = [await createUser({ role: "admin" }), await createUser(), await createUser()];
    const result = await createResult(await createRace(3));
    await as(wrong, () => claim(result, wrong));
    await as(admin, () => sql("update public.result_claims set status = 'rejected' where user_id = $1", [wrong]));
    await as(right, () => claim(result, right));
    await as(admin, () => sql("update public.result_claims set status = 'approved' where user_id = $1", [right]));
    await expect(
      as(admin, () => sql("update public.result_claims set status = 'approved' where user_id = $1", [wrong])),
    ).rejects.toThrow(/duplicate key/);
  });

  it("does not let a runner approve their own claim, or ask again after a no", async () => {
    const runner = await createUser();
    const result = await createResult(await createRace(3));
    await as(runner, () => claim(result, runner));
    await as(runner, () => sql("update public.result_claims set status = 'approved'"));
    expect(await one("select status from public.result_claims")).toEqual({ status: "pending" });
    await expect(
      as(runner, () => sql("insert into public.result_claims (result_id, user_id, status) values ($1, $2, 'approved')", [result, runner])),
    ).rejects.toThrow(/permission denied/);

    await sql("update public.result_claims set status = 'rejected'");
    await as(runner, () => sql("delete from public.result_claims"));
    await expect(as(runner, () => claim(result, runner))).rejects.toThrow(/duplicate key/);
  });

  it("lets a runner take their own claim back", async () => {
    const runner = await createUser();
    const result = await createResult(await createRace(3));
    await as(runner, () => claim(result, runner));
    await as(runner, () => sql("delete from public.result_claims"));
    expect(await sql("select 1 from public.result_claims")).toEqual([]);
  });
});

describe("a hidden result disappears at once", () => {
  it("is gone from search, the race page, the profile and its old link", async () => {
    const runner = await createUser({ adult: true, isPublic: true });
    const admin = await createUser({ role: "admin" });
    const handle = await handleOf(runner);
    const race = await createRace(3);
    const result = await createResult(race, { name: "Zarmina Testwala", bib: "ZT-9041" });
    await createClaim(result, runner);

    const everywhere = async () => ({
      byName: (await search("zarmina testwala")).length,
      byBib: (await search("zt-9041")).length,
      racePage: (await sql("select 1 from public.list_race_results($1, $2)", [race.id, race.distanceId])).length,
      raceCount: (await sql("select 1 from public.list_loaded_results() where race_id = $1", [race.id])).length,
      profile: (await sql("select 1 from public.list_profile_results($1)", [handle])).length,
      oldLink: (await sql("select 1 from public.get_result($1)", [result])).length,
    });
    const found = { byName: 1, byBib: 1, racePage: 1, raceCount: 1, profile: 1, oldLink: 1 };
    const gone = { byName: 0, byBib: 0, racePage: 0, raceCount: 0, profile: 0, oldLink: 0 };

    expect(await as(null, everywhere)).toEqual(found);
    await as(admin, () => sql("update public.results set hidden = true where id = $1", [result]));

    // Gone for visitors, for the runner who owns it, and for the admin on the public pages.
    expect(await as(null, everywhere)).toEqual(gone);
    expect(await as(runner, everywhere)).toEqual(gone);
    expect(await as(admin, everywhere)).toEqual(gone);

    // Also gone when someone reads the table, not the page.
    expect(await as(runner, () => sql("select * from public.results where id = $1", [result]))).toEqual([]);
    await expect(as(null, () => sql("select * from public.results"))).rejects.toThrow(/permission denied/);

    // The admin still has it, and can bring it back.
    expect(await as(admin, () => sql("select 1 from public.results where id = $1", [result]))).toHaveLength(1);
    await as(admin, () => sql("update public.results set hidden = false where id = $1", [result]));
    expect(await as(null, everywhere)).toEqual(found);
  });

  it("cannot be claimed any more", async () => {
    const runner = await createUser();
    const result = await createResult(await createRace(3), { hidden: true });
    await expect(as(runner, () => claim(result, runner))).rejects.toThrow(/row-level security/);
  });

  it("stays hidden when the same file is imported again", async () => {
    const admin = await createUser({ role: "admin" });
    const race = await createRace(3);
    const result = await createResult(race, { bib: "77", hidden: true });
    await as(admin, () =>
      sql(
        `insert into public.results (race_id, race_distance_id, bib, name, chip_seconds) values ($1, $2, '77', 'Corrected', 2999)
         on conflict (race_distance_id, bib) do update set name = excluded.name, chip_seconds = excluded.chip_seconds`,
        [race.id, race.distanceId],
      ),
    );
    expect(await one("select name, hidden from public.results where id = $1", [result])).toEqual({ name: "Corrected", hidden: true });
  });
});

describe("asking to hide a result", () => {
  const ask = (resultId: string) =>
    sql("insert into public.hide_requests (result_id, reason, contact_email) values ($1, 'Please', 'me@example.test')", [resultId]);

  it("works without an account, and only the admin can read it", async () => {
    const result = await createResult(await createRace(3));
    const [runner, admin] = [await createUser(), await createUser({ role: "admin" })];
    await as(null, () => ask(result));

    await expect(as(null, () => sql("select * from public.hide_requests"))).rejects.toThrow(/permission denied/);
    expect(await as(runner, () => sql("select * from public.hide_requests"))).toEqual([]);
    expect(await as(admin, () => sql("select * from public.hide_requests"))).toHaveLength(1);
  });

  it("closes the open requests when the admin hides the result", async () => {
    const admin = await createUser({ role: "admin" });
    const result = await createResult(await createRace(3));
    await as(null, () => ask(result));
    await as(null, () => ask(result));
    await as(admin, () => sql("update public.results set hidden = true where id = $1", [result]));
    expect(await sql("select distinct status from public.hide_requests")).toEqual([{ status: "done" }]);
  });

  it("takes no more than 5 open requests for one result, and none for a hidden one", async () => {
    const race = await createRace(3);
    const result = await createResult(race);
    for (let i = 0; i < 5; i++) await as(null, () => ask(result));
    await expect(as(null, () => ask(result))).rejects.toThrow(/row-level security/);

    const hidden = await createResult(race, { hidden: true });
    await expect(as(null, () => ask(hidden))).rejects.toThrow(/row-level security/);
  });
});

describe("loading results", () => {
  it("refuses results from a kids' race", async () => {
    const race = await createRace(3);
    const kids = await createDistance(race.id, "Kids race", null, true);
    await expect(
      attempt("insert into public.results (race_id, race_distance_id, bib, name, chip_seconds) values ($1, $2, '1', 'A child', 600)", [race.id, kids]),
    ).rejects.toThrow(/kids_results_not_allowed/);

    await createResult(race);
    await expect(attempt("update public.race_distances set is_kids = true where id = $1", [race.distanceId])).rejects.toThrow(
      /distance_has_results/,
    );
  });

  it("refuses a row without a time, a distance of another race, and contact details in a name", async () => {
    const [race, other] = [await createRace(3), await createRace(4)];
    await expect(createResultRaw(race.id, race.distanceId, "No Time", null)).rejects.toThrow(/check constraint/);
    await expect(createResultRaw(race.id, other.distanceId, "Wrong Race", 3000)).rejects.toThrow(/foreign key/);
    await expect(createResultRaw(race.id, race.distanceId, "Ali 0300 1234567", 3000)).rejects.toThrow(/results_name_no_contact/);
  });

  it("does not delete a race that has results", async () => {
    const admin = await createUser({ role: "admin" });
    const [empty, loaded] = [await createRace(3), await createRace(3)];
    await createResult(loaded);
    await as(admin, () => sql("delete from public.races where id = $1", [empty.id]));
    await expect(as(admin, () => sql("delete from public.races where id = $1", [loaded.id]))).rejects.toThrow(/foreign key/);
    await expect(as(admin, () => sql("delete from public.race_distances where id = $1", [loaded.distanceId]))).rejects.toThrow(/foreign key/);
  });
});

function createResultRaw(raceId: string, distanceId: string, name: string, chip: number | null) {
  return attempt("insert into public.results (race_id, race_distance_id, bib, name, chip_seconds) values ($1, $2, 'x', $3, $4)", [
    raceId,
    distanceId,
    name,
    chip,
  ]);
}

describe("search", () => {
  it("finds a name by any of its words, in any order and any case", async () => {
    const result = await createResult(await createRace(3), { name: "Muhammad Zubairtest Khan" });
    for (const text of ["zubairtest", "KHAN zubairtest", "  muhammad   khan zubairt "]) {
      expect((await as(null, () => search(text))).map((row) => row.id), text).toContain(result);
    }
    expect(await as(null, () => search("zubairtest ahmed"))).toEqual([]);
  });

  it("finds a bib only when it matches in full, and puts it first", async () => {
    const race = await createRace(3);
    await createResult(race, { bib: "QX12345", name: "Someone Else" });
    const exact = await createResult(race, { bib: "QX1234", name: "The One" });
    expect((await as(null, () => search("qx1234"))).map((row) => row.id)).toEqual([exact]);
  });

  it("treats %, _ and \\ as plain letters and an empty search as nothing", async () => {
    await createResult(await createRace(3), { name: "Plain Name" });
    for (const text of ["%", "%%", "__", "\\", "", "   "]) expect(await as(null, () => search(text)), text).toEqual([]);
  });

  it("names the runner's profile only when it is public and the claim is approved", async () => {
    const race = await createRace(3);
    const open = await createUser({ adult: true, isPublic: true });
    const closed = await createUser({ adult: true });
    const cards = async (id: string) =>
      as(null, () => one<{ runner_handle: string | null; claim_status: string }>("select * from public.get_result($1)", [id]));

    const a = await createResult(race);
    await createClaim(a, open);
    expect(await cards(a)).toMatchObject({ runner_handle: await handleOf(open), claim_status: "approved" });

    const b = await createResult(race);
    await createClaim(b, closed);
    expect(await cards(b)).toMatchObject({ runner_handle: null, claim_status: "approved" });

    const c = await createResult(race);
    await createClaim(c, open, "pending");
    expect(await cards(c)).toMatchObject({ runner_handle: null, claim_status: "pending" });
  });
});

describe("profile results", () => {
  it("lists approved results only", async () => {
    const runner = await createUser({ adult: true, isPublic: true });
    const race = await createRace(3);
    const approved = await createResult(race);
    await createClaim(approved, runner, "approved");
    await createClaim(await createResult(race), runner, "pending");
    await createClaim(await createResult(race), runner, "rejected");
    const rows = await as(null, async () => sql<{ id: string }>("select id from public.list_profile_results($1)", [await handleOfVisible(runner)]));
    expect(rows.map((row) => row.id)).toEqual([approved]);
  });
});

/** A visitor cannot read the profiles table, so this looks the handle up through the public function. */
async function handleOfVisible(userId: string) {
  const handles = await sql<{ handle: string }>("select runner_handle as handle from public.search_results('test finisher', 100)");
  const handle = handles.find((row) => row.handle)?.handle;
  if (!handle) throw new Error(`No public handle found for ${userId}`);
  return handle;
}

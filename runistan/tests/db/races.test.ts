import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { as, createRace, createResult, createUser, one, sql, withDatabase } from "./harness";

withDatabase();

const race = async (changes: object = {}) => ({
  slug: `test-race-${randomUUID().slice(0, 8)}`,
  name: "Test Race",
  organiser: "Test Organiser",
  city_id: (await one<{ id: string }>("select id from public.cities where slug = 'islamabad'")).id,
  race_date: "2027-05-02",
  date_confirmed: true,
  ...changes,
});
const distance = (label: string, changes: object = {}) => ({ label, km: 5, is_kids: false, ...changes });

const save = (user: string | null, id: string | null, details: object, distances: object[]) =>
  as(user, () => one<{ slug: string }>("select public.save_race($1, $2, $3) as slug", [id, JSON.stringify(details), JSON.stringify(distances)]));

const labels = async (slug: string) =>
  (
    await sql<{ label: string }>(
      "select d.label from public.race_distances d join public.races r on r.id = d.race_id where r.slug = $1 order by d.label",
      [slug],
    )
  ).map((row) => row.label);

describe("saving a race", () => {
  it("adds, changes and removes distances together with the race", async () => {
    const admin = await createUser({ role: "admin" });
    const details = await race();
    const { slug } = await save(admin, null, details, [distance("5K"), distance("10K", { km: 10, fee_min_pkr: 2000 })]);
    expect(slug).toBe(details.slug);
    expect(await labels(slug)).toEqual(["10K", "5K"]);

    const { id } = await one<{ id: string }>("select id from public.races where slug = $1", [slug]);
    const kept = await one<{ id: string }>("select id from public.race_distances where race_id = $1 and label = '5K'", [id]);
    await save(admin, id, { ...details, name: "New Name" }, [distance("5K fun run", { id: kept.id }), distance("Half", { km: 21.0975 })]);
    expect(await labels(slug)).toEqual(["5K fun run", "Half"]);
    expect(await one("select name from public.races where id = $1", [id])).toEqual({ name: "New Name" });
    expect(await one("select label from public.race_distances where id = $1", [kept.id])).toEqual({ label: "5K fun run" });
  });

  it("changes nothing when one distance is wrong", async () => {
    const admin = await createUser({ role: "admin" });
    const details = await race();
    await expect(save(admin, null, details, [distance("5K"), distance("5K")])).rejects.toThrow(/race_distances_race_id_label_key/);
    expect(await sql("select 1 from public.races where slug = $1", [details.slug])).toEqual([]);

    const loaded = await createRace(3);
    await createResult(loaded);
    const before = await one("select * from public.races where id = $1", [loaded.id]);
    await expect(save(admin, loaded.id, await race(), [distance("Another one")])).rejects.toThrow(/foreign key/);
    expect(await one("select * from public.races where id = $1", [loaded.id])).toEqual(before);
  });

  it("moves the day of the last check only when the admin says so", async () => {
    const admin = await createUser({ role: "admin" });
    const { id } = await createRace(3);
    await sql("update public.races set last_checked_at = '2026-01-01T00:00:00Z' where id = $1", [id]);
    const year = async () => (await one<{ year: number }>("select extract(year from last_checked_at)::int as year from public.races where id = $1", [id])).year;

    const details = await race();
    await save(admin, id, details, []);
    expect(await year()).toBe(2026);
    await save(admin, id, { ...details, last_checked_at: "2027-01-02T00:00:00Z" }, []);
    expect(await year()).toBe(2027);
  });

  it("is only for the admin", async () => {
    const runner = await createUser();
    const { id } = await createRace(-30);
    await expect(save(null, null, await race(), [])).rejects.toThrow(/permission denied/);
    await expect(save(runner, null, await race(), [])).rejects.toThrow(/row-level security/);
    await expect(save(runner, id, await race(), [])).rejects.toThrow(/admin_only/);
  });
});

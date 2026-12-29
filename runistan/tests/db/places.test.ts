import { describe, expect, it } from "vitest";
import { findPlace } from "@/lib/places";
import { as, createUser, one, sql, withDatabase } from "./harness";

withDatabase();

interface Row {
  slug: string;
  name: string;
  name_ur: string;
  lat: number;
  lng: number;
}

describe("the list of towns", () => {
  it("has several hundred towns, all of them in Pakistan, with a name in both languages", async () => {
    const places = await sql<Row>("select slug, name, name_ur, lat, lng from public.cities");
    expect(places.length).toBeGreaterThan(400);
    for (const { slug, name, name_ur, lat, lng } of places) {
      expect(slug, slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(name, slug).toMatch(/^[A-Z][A-Za-z ()-]+$/);
      expect(name_ur, slug).toMatch(/^[\u0600-\u06ff ()]+$/);
      expect(lat > 23.6 && lat < 37.1 && lng > 60.8 && lng < 77.1, slug).toBe(true);
    }
  });

  it("finds every town by its own name, in both languages", async () => {
    const places = await sql<Row>("select slug, name, name_ur, lat, lng from public.cities");
    for (const place of places) {
      expect(findPlace(places, place.name)?.slug, place.name).toBe(place.slug);
      expect(findPlace(places, place.name_ur)?.slug, place.name_ur).toBe(place.slug);
    }
  });
});

describe("a club in a village", () => {
  const club = async (village: string) => ({
    slug: "village-club", name: "Village Club", village,
    city_id: (await one<{ id: string }>("select id from public.cities where slug = 'gujar-khan'")).id,
  });

  it("keeps the name of the village, and its leader can change it", async () => {
    const leader = await createUser();
    const details = await club("Mankiala");
    await as(leader, () => sql("select public.register_club($1)", [JSON.stringify(details)]));
    const saved = () => one<{ id: string; village: string }>("select id, village from public.clubs where slug = 'village-club'");
    expect((await saved()).village).toBe("Mankiala");
    await as(leader, async () => sql("select public.save_my_club($1, $2)", [(await saved()).id, JSON.stringify({ ...details, village: "Sagri" })]));
    expect((await saved()).village).toBe("Sagri");
  });

  it("refuses a phone number as a village", async () => {
    const leader = await createUser();
    const details = JSON.stringify(await club("Call 0300 1234567"));
    await expect(as(leader, () => sql("select public.register_club($1)", [details]))).rejects.toThrow(/clubs_village_no_contact/);
  });
});

describe("a race that someone tells us about", () => {
  const suggest = (user: string | null, owner: string, more: { name?: string; about?: string; link?: string } = {}) =>
    as(user, () =>
      sql(
        `insert into public.race_suggestions (user_id, name, city_id, about, link)
         values ($1, $2, (select id from public.cities where slug = 'chitral'), $3, $4)`,
        [owner, more.name ?? "Chitral Hill Run", more.about ?? null, more.link ?? null],
      ),
    );
  const seen = (user: string | null) => as(user, () => sql<{ id: string }>("select id from public.race_suggestions"));

  it("is seen only by the person who sent it and the admin", async () => {
    const [me, other, admin] = [await createUser(), await createUser(), await createUser({ role: "admin" })];
    await suggest(me, me);
    expect([await seen(me), await seen(other), await seen(admin)].map((list) => list.length)).toEqual([1, 0, 1]);
    await expect(seen(null)).rejects.toThrow(/permission denied/);
    await expect(suggest(null, me)).rejects.toThrow(/permission denied/);
    await expect(suggest(other, me)).rejects.toThrow(/row-level security/);
  });

  it("is decided only by the admin", async () => {
    const [me, admin] = [await createUser(), await createUser({ role: "admin" })];
    await suggest(me, me);
    const approve = () => sql("update public.race_suggestions set status = 'approved' returning id");
    expect(await as(me, approve)).toEqual([]);
    expect(await as(admin, approve)).toHaveLength(1);
    await expect(as(me, () => sql("update public.race_suggestions set name = 'Another'"))).rejects.toThrow(/permission denied/);
    await expect(
      as(me, () => sql("insert into public.race_suggestions (user_id, name, city_id, status) select $1, 'X', id, 'approved' from public.cities limit 1", [me])),
    ).rejects.toThrow(/permission denied/);
  });

  it("holds no phone number or email", async () => {
    const me = await createUser();
    for (const more of [{ name: "Run 0300 1234567" }, { about: "Write to run@example.com" }, { link: "https://wa.me/923001234567" }]) {
      await expect(suggest(me, me, more)).rejects.toThrow(/race_suggestions_no_contact/);
    }
  });

  it("stops at five that wait", async () => {
    const me = await createUser();
    for (let i = 0; i < 5; i++) await suggest(me, me);
    await expect(suggest(me, me)).rejects.toThrow(/too_many_races/);
  });

  it("is in the download of my data", async () => {
    const [me, other] = [await createUser(), await createUser()];
    await suggest(me, me);
    await suggest(other, other, { name: "Another Run" });
    const [{ data }] = await as(me, () => sql<{ data: { races_you_told_us_about: { race: string }[] } }>("select public.get_my_data() as data"));
    expect(data.races_you_told_us_about.map(({ race }) => race)).toEqual(["Chitral Hill Run"]);
  });
});

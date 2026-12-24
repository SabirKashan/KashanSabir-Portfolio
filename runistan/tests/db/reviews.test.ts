import { describe, expect, it } from "vitest";
import { as, createClaim, createRace, createResult, createUser, one, sql, withDatabase } from "./harness";

withDatabase();

const review = (raceId: string, userId: string, score = 4, body: string | null = "Good water stops") =>
  sql(
    `insert into public.race_reviews (race_id, user_id, course, water, timing, medal, value, body)
     values ($1, $2, $3, $3, $3, $3, $3, $4)`,
    [raceId, userId, score, body],
  );

async function finisher(race: { id: string; distanceId: string }, claimStatus = "approved") {
  const user = await createUser({ name: "Finisher" });
  await createClaim(await createResult(race), user, claimStatus);
  return user;
}

describe("reviews open the day after the race", () => {
  it("is closed before the race and on race day, and open the day after", async () => {
    for (const [daysAgo, open] of [[-1, false], [0, false], [1, true], [30, true]] as const) {
      const race = await createRace(daysAgo);
      const runner = await finisher(race);
      expect(await as(runner, () => one("select public.can_review_race($1) as open", [race.id])), `${daysAgo} days ago`).toEqual({ open });
      const write = as(runner, () => review(race.id, runner));
      if (open) await write;
      else await expect(write).rejects.toThrow(/row-level security/);
    }
  });

  it("stays closed while the date of the race is not confirmed", async () => {
    const race = await createRace(40, { confirmed: false });
    const runner = await finisher(race);
    await expect(as(runner, () => review(race.id, runner))).rejects.toThrow(/row-level security/);
  });
});

describe("only runners with an approved result in that race can review it", () => {
  it("refuses everyone else", async () => {
    const [race, other] = [await createRace(3), await createRace(3)];
    // The result of another runner does not open the reviews for you.
    await finisher(race);
    const hidden = await finisher(race);
    await sql("update public.results set hidden = true where id in (select result_id from public.result_claims where user_id = $1)", [hidden]);
    const people = {
      "no result": await createUser(),
      "a hidden result": hidden,
      "a waiting claim": await finisher(race, "pending"),
      "a rejected claim": await finisher(race, "rejected"),
      "a result in another race": await finisher(other),
    };
    for (const [who, person] of Object.entries(people)) {
      await expect(as(person, () => review(race.id, person)), who).rejects.toThrow(/row-level security/);
    }
    await expect(as(null, () => review(race.id, people["no result"]))).rejects.toThrow(/permission denied/);
  });

  it("takes one review for each runner, with scores from 1 to 5 and up to 300 characters", async () => {
    const race = await createRace(3);
    const runner = await finisher(race);
    await expect(as(runner, () => review(race.id, runner, 0))).rejects.toThrow(/check constraint/);
    await expect(as(runner, () => review(race.id, runner, 6))).rejects.toThrow(/check constraint/);
    await expect(as(runner, () => review(race.id, runner, 5, "x".repeat(301)))).rejects.toThrow(/check constraint/);
    await expect(as(runner, () => review(race.id, runner, 5, "Call me on 0300 1234567"))).rejects.toThrow(/race_reviews_body_no_contact/);
    await as(runner, () => review(race.id, runner, 5, "x".repeat(300)));
    await expect(as(runner, () => review(race.id, runner))).rejects.toThrow(/duplicate key/);
  });
});

describe("the admin approves each review", () => {
  const visible = (raceId: string) => as(null, () => sql("select * from public.list_race_reviews($1)", [raceId]));

  it("shows a review only after approval, and hides it again when it changes", async () => {
    const [admin, race] = [await createUser({ role: "admin" }), await createRace(3)];
    const runner = await finisher(race);
    await as(runner, () => review(race.id, runner));
    const { id } = await one<{ id: string }>("select id from public.race_reviews where user_id = $1", [runner]);
    expect(await visible(race.id)).toEqual([]);

    await expect(as(runner, () => sql("select public.decide_review($1, true)", [id]))).rejects.toThrow(/admin_only/);
    await expect(as(runner, () => sql("update public.race_reviews set status = 'approved'"))).rejects.toThrow(/permission denied/);
    await as(admin, () => sql("select public.decide_review($1, true)", [id]));
    expect(await visible(race.id)).toHaveLength(1);

    await as(runner, () => sql("update public.race_reviews set body = 'I changed my mind'"));
    expect(await visible(race.id)).toEqual([]);
  });

  it("does not let the admin rewrite someone's review", async () => {
    const [admin, race] = [await createUser({ role: "admin" }), await createRace(3)];
    const runner = await finisher(race);
    await as(runner, () => review(race.id, runner));
    await as(admin, () => sql("update public.race_reviews set body = 'Best race ever'"));
    expect(await one("select body from public.race_reviews where user_id = $1", [runner])).toEqual({ body: "Good water stops" });
  });

  it("names the writer only when their profile is public", async () => {
    const race = await createRace(3);
    const runner = await finisher(race);
    await as(runner, () => review(race.id, runner));
    await sql("update public.race_reviews set status = 'approved'");
    expect((await visible(race.id))[0]).toMatchObject({ reviewer_name: null, reviewer_handle: null });
    await sql("update public.profiles set is_adult = true, is_public = true where user_id = $1", [runner]);
    expect((await visible(race.id))[0]).toMatchObject({ reviewer_name: "Finisher" });
  });

  it("gives an average only from 5 approved reviews", async () => {
    const race = await createRace(3);
    const summary = () =>
      as(null, () => one<{ review_count: number; course: string | null }>("select * from public.get_race_review_summary($1)", [race.id]));
    for (const score of [5, 4, 4, 3]) await review(race.id, await createUser(), score);
    await sql("update public.race_reviews set status = 'approved' where race_id = $1", [race.id]);
    await review(race.id, await createUser(), 1); // waiting, so it does not count
    expect(await summary()).toMatchObject({ review_count: 4, course: null, water: null, timing: null, medal: null, value: null });

    await sql("update public.race_reviews set status = 'approved' where race_id = $1", [race.id]);
    const five = await summary();
    expect(five.review_count).toBe(5);
    expect(Number(five.course)).toBe(3.4);
  });
});

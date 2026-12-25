import { expect, test } from "@playwright/test";
import { claim, createChallenge, createRace, createResult, createSeason, one, runChallenge, sql, unique } from "./support/db";
import { signIn, signInElsewhere } from "./support/people";
import { pngSize } from "./support/png";

test("a runner sends a screenshot, the admin says yes, and the medal is there", async ({ page, browser }) => {
  test.slow();
  const challenge = await createChallenge({ value: 5 });
  const runner = await signIn(page);
  const admin = await signInElsewhere(browser, { role: "admin" });
  const path = `/challenges/${challenge.slug}`;

  await page.goto(path);
  await page.getByRole("button", { name: "Join this challenge" }).click();
  await expect(page.getByText("You have 0 km of 5 km")).toBeVisible();
  expect((await page.request.get(`/medal/${challenge.slug}`)).status()).toBe(404);

  await page.getByLabel("Distance in km").fill("6.2");
  await page.getByLabel("Running time").fill("41:10");
  const file = page.getByLabel("Screenshot from your running app");
  await file.setInputFiles({ name: "fake.png", mimeType: "image/png", buffer: Buffer.from("not a picture") });
  await page.getByRole("button", { name: "Send this run" }).click();
  await expect(page.getByText("We cannot read this picture.", { exact: false })).toBeVisible();
  await file.setInputFiles({ name: "run.png", mimeType: "image/png", buffer: await page.screenshot() });
  await page.getByRole("button", { name: "Send this run" }).click();
  await expect(page.getByText("Thank you. Your run waits for a check.")).toBeVisible();
  await expect(page.getByText("Waiting for a check", { exact: true })).toBeVisible();

  const { id } = await one<{ id: string }>("select id from public.challenge_runs where user_id = $1", [runner.id]);
  expect((await page.request.get(`/screenshot/${id}`)).headers()["content-type"]).toBe("image/jpeg");
  const visitor = await (await browser.newContext()).newPage();
  expect((await visitor.request.get(`/screenshot/${id}`)).status()).toBe(404);

  await admin.page.goto("/admin/challenge-runs");
  const row = admin.page.getByRole("listitem").filter({ hasText: runner.name });
  await expect(row.first()).toContainText("6.2 km in 41:10");
  await row.first().getByRole("button", { name: "Approve" }).click();
  await expect(async () => {
    expect((await page.request.get(`/medal/${challenge.slug}`)).status()).toBe(200);
  }).toPass();
  expect(pngSize(await (await page.request.get(`/medal/${challenge.slug}?lang=ur`)).body())).toEqual({ width: 1080, height: 1920 });
  await page.reload();
  await expect(page.getByText("You reached the goal")).toBeVisible();

  // The runner's page is private, so visitors see the score without a name.
  await visitor.goto(path);
  await expect(visitor.getByText("6.2 km")).toBeVisible();
  await expect(visitor.getByRole("main")).not.toContainText(runner.name);
  const { token } = await one<{ token: string }>("select token from public.challenge_reports where challenge_id = $1", [challenge.id]);
  await visitor.goto(`/report/${token}`);
  await expect(visitor.getByRole("main")).toContainText("Finishers");
  await expect(visitor.getByRole("main")).not.toContainText(runner.name);
});

test("the admin makes a challenge with a logo, and it stays a draft until the box is ticked", async ({ page }) => {
  await signIn(page, { role: "admin" });
  const slug = `e2e-challenge-${unique()}`;
  await page.goto("/admin/challenges/new");
  await page.getByLabel("Name", { exact: true }).fill("Spring kilometres");
  await page.getByLabel("Address of the page").fill(slug);
  await page.getByLabel("Brand", { exact: true }).fill("Test Brand");
  await page.getByLabel("Logo").setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: await page.screenshot() });
  await page.getByLabel("First day").fill("2027-03-01");
  await page.getByLabel("Last day").fill("2027-02-01");
  await page.getByLabel("Number to reach").fill("50");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("The last day must not be before the first day.")).toBeVisible();
  await page.getByLabel("Last day").fill("2027-03-31");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page).toHaveURL(`/admin/challenges/${slug}?saved=1`);
  const path = `/challenges/${slug}`;
  expect((await page.request.get(path, { headers: { cookie: "" } })).status()).toBe(404);
  await page.getByLabel("Show this challenge on the site").check();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status").getByText("Saved.").last()).toBeVisible();
  // "Saved." is still there from before, so wait for the page itself.
  await expect(async () => {
    expect((await page.request.get(path, { headers: { cookie: "" } })).status()).toBe(200);
  }).toPass();
  expect((await page.request.get(`/logo/${slug}`)).headers()["content-type"]).toBe("image/png");
});

test("anyone can check the lucky draw", async ({ page }) => {
  const challenge = await createChallenge({ value: 5, winners: 1 });
  const admin = await signIn(page, { role: "admin" });
  await runChallenge(challenge.id, admin.id, 6);
  await page.goto(`/admin/challenges/${challenge.slug}`);
  await page.getByLabel("Yes, choose the winners now").check();
  await page.getByRole("button", { name: "Run the lucky draw" }).click();
  await expect(page.getByText("The draw can start on the fourth day after the challenge ends.")).toBeVisible();
  await sql("update public.challenges set starts_on = private.today() - 20, ends_on = private.today() - 10 where id = $1", [challenge.id]);
  await page.getByRole("button", { name: "Run the lucky draw" }).click();
  await expect(page.getByText("The draw is done.", { exact: false }).first()).toBeVisible();
  await page.goto(`/challenges/${challenge.slug}`);
  await expect(page.getByText("We worked the draw out again just now, and the winners are the same.")).toBeVisible();
  await expect(page.getByText("You won a prize")).toBeVisible();
});

test("a company team gets points from official results", async ({ page, browser }) => {
  test.slow();
  const race = await createRace();
  const season = await createSeason([race.id]);
  const captain = await signIn(page);
  const mate = await signInElsewhere(browser);
  const company = `Company ${unique()}`;
  // Another test can make a newer season at the same time.
  await sql("update public.seasons set created_at = now() + interval '9 days' where id = $1", [season.id]);

  await page.goto("/league");
  await page.getByLabel("Company").fill(company);
  await page.getByLabel("Name of the team").fill("Fast Four");
  await page.getByRole("button", { name: "Start a team" }).click();
  await expect(page.getByText("Your team waits for the admin.", { exact: false })).toBeVisible();
  const { code } = await one<{ code: string }>("select k.code from private.team_codes k join public.teams t on t.id = k.team_id where t.company = $1", [company]);
  await mate.page.goto(`/league/join/${code}`);
  await mate.page.getByRole("button", { name: "Join this team" }).click();
  await expect(mate.page).toHaveURL("/league");
  await expect(mate.page.getByRole("main")).toContainText(captain.name);

  const result = await createResult(race, { distance: "10K" });
  await claim(result.id, captain.id);
  const admin = await signInElsewhere(browser, { role: "admin" });
  await admin.page.goto("/admin/teams");
  const row = admin.page.getByRole("listitem").filter({ hasText: company });
  await row.getByRole("button", { name: "Approve" }).click();
  await expect(row.getByText("Approved")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("listitem").filter({ hasText: company }).filter({ hasText: "20" })).toBeVisible();
});

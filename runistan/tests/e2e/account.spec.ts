import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { claim, createChallenge, createClub, createRace, createResult, createWeeklyRun, runChallenge, sessionsOf, sql } from "./support/db";
import { linkFor, newEmail, signIn } from "./support/people";

test("someone signs in from a run, gives a name, and joins the run", async ({ page }) => {
  const club = await createClub();
  const run = await createWeeklyRun(club.id);
  const [today] = await sessionsOf(run.id);
  const email = newEmail();

  await page.goto(`/runs/${today.id}`);
  await page.getByRole("link", { name: "I'm coming" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign in");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a link" }).click();
  await expect(page.getByText(`We sent a sign-in link to ${email}.`)).toBeVisible();

  const link = await linkFor(email);
  await page.goto(link);
  await expect(page.getByText("Welcome. Your page is private until you make it public.")).toBeVisible();
  await page.getByLabel("Name").fill("Newest Test Runner");
  await page.getByLabel("Yes", { exact: true }).check();
  await page.getByRole("button", { name: "Save" }).click();

  await expect(page).toHaveURL(`/runs/${today.id}`);
  await page.getByRole("button", { name: "I'm coming" }).click();
  await expect(page.getByText("You are coming", { exact: true })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Newest Test Runner" })).toContainText("you");

  // A link works once.
  await page.context().clearCookies();
  await page.goto(link);
  await expect(page.getByText("This sign-in link is too old or was used before. Ask for a new one.")).toBeVisible();
});

test("the own page shows the next runs, the clubs and the challenges, and nobody else sees them", async ({ page, browser }) => {
  const club = await createClub();
  const run = await createWeeklyRun(club.id);
  const [today, later] = await sessionsOf(run.id);
  const challenge = await createChallenge();
  const me = await signIn(page, { isPublic: true });
  const path = `/r/${me.handle}`;
  const main = page.getByRole("main");

  await page.goto(path);
  await expect(main).toContainText("You have not said yes to a run yet.");
  await expect(page.getByRole("link", { name: "Find a club" })).toBeVisible();

  await sql("insert into public.club_members (club_id, user_id, status) values ($1, $2, 'member')", [club.id, me.id]);
  await runChallenge(challenge.id, me.id, 3);
  await page.goto(`/runs/${later.id}`);
  await page.getByRole("button", { name: "I'm coming" }).click();
  await expect(page.getByText("You are coming", { exact: true })).toBeVisible();
  await page.goto(`/runs/${today.id}`);
  await page.getByRole("button", { name: "I'm coming" }).click();
  await expect(page.getByText("You are coming", { exact: true })).toBeVisible();
  await sql("update public.run_sessions set status = 'cancelled' where id = $1", [today.id]);

  await page.goto(path);
  await expect(main.getByRole("link", { name: run.title })).toHaveCount(2);
  await expect(main.getByRole("link", { name: run.title }).first()).toContainText("Cancelled");
  await expect(main.getByRole("link", { name: run.title }).last()).toContainText("You are coming");
  await expect(main.getByRole("link", { name: club.name })).toContainText("You are a member");
  await expect(main.getByRole("link", { name: challenge.name })).toContainText("6 days left");
  await expect(page.getByRole("link", { name: "Find a club" })).toHaveCount(0);

  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(path);
  await expect(visitor.getByRole("heading", { level: 1 })).toHaveText(me.name);
  for (const secret of [run.title, club.name, challenge.name]) expect(await visitor.content()).not.toContain(secret);
});

test("a page is private until the runner makes it public", async ({ page, browser }) => {
  const runner = await signIn(page);
  const visitor = await (await browser.newContext()).newPage();
  const path = `/r/${runner.handle}`;
  const preview = `/og/en/runner/${runner.handle}`;

  expect((await visitor.goto(path))!.status()).toBe(404);
  // A preview image is the same for everyone, so the owner does not get it either.
  expect((await page.request.get(preview)).status()).toBe(404);

  await page.goto("/settings");
  await page.getByLabel("Everyone").check();
  await page.getByLabel("Town or city").fill("Lahore");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved.")).toBeVisible();

  expect((await visitor.goto(path))!.status()).toBe(200);
  await expect(visitor.getByRole("heading", { level: 1 })).toHaveText(runner.name);
  await expect(visitor.getByRole("main")).toContainText("Lahore");
  expect((await visitor.request.get(preview)).status()).toBe(200);
  expect(await visitor.content()).not.toContain(runner.email);
});

test("someone under 18 cannot have a public page", async ({ page }) => {
  const runner = await signIn(page, { adult: null });
  await page.goto("/settings");
  await page.getByLabel("No", { exact: true }).check();
  await page.getByLabel("Everyone").check();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Only people who are 18 or older can have a public page.")).toBeVisible();
  expect(await sql("select is_public from public.profiles where user_id = $1", [runner.id])).toEqual([{ is_public: false }]);
});

test("a runner downloads their data and deletes the account", async ({ page }) => {
  const race = await createRace();
  const result = await createResult(race);
  const runner = await signIn(page);
  await claim(result.id, runner.id);

  await page.goto("/settings");
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download my data" }).click();
  const data = await readFile(await (await download).path(), "utf8");
  expect(JSON.parse(data)).toBeTruthy();
  for (const mine of [runner.email, runner.name, runner.handle, result.name]) expect(data).toContain(mine);

  await page.locator("summary").click();
  await page.getByLabel("Yes, delete my account").check();
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page.getByText("Your account is deleted.")).toBeVisible();

  expect(await sql("select 1 from auth.users where id = $1", [runner.id])).toEqual([]);
  expect(await sql("select 1 from public.profiles where user_id = $1", [runner.id])).toEqual([]);
  // The result belongs to the organiser. It stays, and another runner could claim it now.
  expect(await sql("select 1 from public.results where id = $1", [result.id])).toHaveLength(1);
  await page.goto("/me");
  await expect(page).toHaveURL("/sign-in?next=%2Fme");
});

test("signing out works", async ({ page }) => {
  await signIn(page);
  await page.goto("/settings");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/");
  await page.goto("/settings");
  await expect(page).toHaveURL("/sign-in?next=%2Fsettings");
});

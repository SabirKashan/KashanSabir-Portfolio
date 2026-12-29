import { expect, test } from "@playwright/test";
import { createClub, createWeeklyRun, join, makeLeader, sessionsOf } from "./support/db";
import { createPerson, signIn, signInElsewhere } from "./support/people";

const cancelled = "This run is cancelled";
const FRIDAY = 5;

test("cancelling this Friday's run leaves next Friday's run unchanged", async ({ page, browser }) => {
  const club = await createClub();
  const run = await createWeeklyRun(club.id, { weekday: FRIDAY });
  const before = await sessionsOf(run.id);
  const [thisFriday, nextFriday] = before;

  const leader = await signInElsewhere(browser);
  await makeLeader(club.id, leader.person.id);
  await leader.page.goto(`/runs/${thisFriday.id}`);
  await leader.page.getByRole("button", { name: "Cancel this date" }).click();
  await expect(leader.page.getByRole("alert").getByText(cancelled)).toBeVisible();

  await page.goto(`/runs/${thisFriday.id}`);
  await expect(page.getByRole("alert").getByText(cancelled)).toBeVisible();
  await expect(page.getByRole("link", { name: "I'm coming" })).toHaveCount(0);

  await page.goto(`/runs/${nextFriday.id}`);
  await expect(page.getByText(cancelled)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "I'm coming" })).toBeVisible();

  const [, ...others] = await sessionsOf(run.id);
  expect(others).toEqual(before.slice(1));
});

test("a club leader changes the time and place of one date only", async ({ page }) => {
  const club = await createClub();
  const run = await createWeeklyRun(club.id, { weekday: FRIDAY, time: "19:30" });
  const [, date, later] = await sessionsOf(run.id);
  const leader = await signIn(page);
  await makeLeader(club.id, leader.id);

  await page.goto(`/runs/${date.id}`);
  await page.getByLabel("Start time").fill("06:15");
  await page.getByLabel("Meeting point").fill("The other gate");
  await page.getByLabel("Note for runners").fill("Bring a light.");
  await page.getByRole("button", { name: "Save this date" }).click();
  await expect(page.getByText("Saved. Only this date changed.")).toBeVisible();

  await page.reload();
  await expect(page.locator("article")).toContainText("6:15 AM");
  await expect(page.getByRole("main")).toContainText("The other gate");
  await expect(page.getByRole("main")).toContainText("Bring a light.");

  await page.goto(`/runs/${later.id}`);
  await expect(page.locator("article")).toContainText("7:30 PM");
  await expect(page.getByRole("main")).not.toContainText("The other gate");
});

test("only people who are coming see the names of the others", async ({ page, browser }) => {
  const club = await createClub();
  const run = await createWeeklyRun(club.id);
  const [today] = await sessionsOf(run.id);
  const friend = await createPerson({ name: "Friendly Test Runner" });
  await join(today.id, friend.id);
  const people = page.getByRole("main");

  // Not signed in: the number, and no name.
  await page.goto(`/runs/${today.id}`);
  await expect(people).toContainText("1 person is coming");
  expect(await page.content()).not.toContain(friend.name);

  // Signed in but not coming: still no name.
  const me = await signIn(page);
  await page.goto(`/runs/${today.id}`);
  await expect(people).toContainText("1 person is coming");
  expect(await page.content()).not.toContain(friend.name);

  await page.getByRole("button", { name: "I'm coming" }).click();
  await expect(people).toContainText("You are coming");
  await expect(people).toContainText("2 people are coming");
  await expect(people).toContainText(friend.name);
  await expect(people).toContainText(me.name);

  await page.getByRole("button", { name: "I can't come" }).click();
  await expect(people).toContainText("1 person is coming");
  await expect(people).not.toContainText(friend.name);

  // An email address is never on the page, not even for people who are coming.
  const other = await signInElsewhere(browser);
  await other.page.goto(`/runs/${today.id}`);
  await other.page.getByRole("button", { name: "I'm coming" }).click();
  await expect(other.page.getByRole("main")).toContainText(friend.name);
  expect(await other.page.content()).not.toContain(friend.email);
});

test("the meeting point of a women-only run is hidden until the leader says yes", async ({ page, browser }) => {
  const club = await createClub({ womenOnly: true });
  const run = await createWeeklyRun(club.id, { womenOnly: true });
  const [today] = await sessionsOf(run.id);
  const secret = run.place;

  for (const path of ["/runs", `/runs/${today.id}`, `/clubs/${club.slug}`, "/"]) {
    await page.goto(path);
    expect(await page.content(), path).not.toContain(secret);
  }
  await page.goto(`/runs/${today.id}`);
  await expect(page.getByRole("main")).toContainText("Test Area");

  // Nobody could answer yet, so the page says so and has no button.
  await expect(page.getByText("no leader of the club has signed up here yet", { exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: "Ask to join" })).toHaveCount(0);

  const leader = await signIn(page);
  await makeLeader(club.id, leader.id);
  const runner = await signInElsewhere(browser);
  await runner.page.goto(`/runs/${today.id}`);
  await runner.page.getByRole("button", { name: "Ask to join" }).click();
  await expect(runner.page.getByText("Your request is waiting for the club leader")).toBeVisible();
  expect(await runner.page.content()).not.toContain(secret);

  await page.goto(`/runs/${today.id}`);
  await expect(page.getByRole("listitem").filter({ hasText: runner.person.name })).toBeVisible();
  await page.getByRole("button", { name: "Say yes" }).click();
  await expect(page.getByText("You said yes", { exact: true })).toBeVisible();

  await runner.page.reload();
  await expect(runner.page.getByText("The club leader said yes. You are coming")).toBeVisible();
  await expect(runner.page.getByRole("main")).toContainText(secret);

  await page.getByRole("button", { name: "Say no" }).click();
  await expect(page.getByText("You said no", { exact: true })).toBeVisible();
  await runner.page.reload();
  await expect(runner.page.getByText("The club leader said no to your request for this run")).toBeVisible();
  expect(await runner.page.content()).not.toContain(secret);
});

test("weekly runs are grouped by day, and the filters work without scripts", async ({ browser }) => {
  const club = await createClub();
  const run = await createWeeklyRun(club.id);
  const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
  await page.goto("/runs");
  await expect(page.getByRole("heading", { level: 2 }).first()).toContainText("Today");
  await expect(page.getByRole("link", { name: run.title })).toBeVisible();

  await page.goto(`/runs?club=${club.slug}`);
  await expect(page.locator("article")).toHaveCount(1);
  await page.goto("/runs?city=karachi");
  await expect(page.getByText("We do not know a weekly run in Karachi yet.")).toBeVisible();
});

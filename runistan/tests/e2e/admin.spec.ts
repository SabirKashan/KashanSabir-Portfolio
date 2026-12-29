import { expect, test } from "@playwright/test";
import { createClub, createWeeklyRun, one, sessionsOf, sql, unique } from "./support/db";
import { signIn, signInElsewhere } from "./support/people";
import { adminPages } from "./support/pages";

test("the admin area does not exist for anyone else", async ({ page }) => {
  for (const path of adminPages) expect((await page.request.get(path)).status(), path).toBe(404);
  await signIn(page);
  for (const path of adminPages) expect((await page.request.get(path)).status(), path).toBe(404);
});

test("the admin adds, changes and deletes a race", async ({ page, browser }) => {
  const mark = unique();
  const slug = `e2e-race-${mark}`;
  const visitor = await (await browser.newContext()).newPage();
  await signIn(page, { role: "admin" });

  await page.goto("/admin/races/new");
  await page.getByLabel("Name").fill(`Test Race ${mark}`);
  await page.getByLabel("Address of the page").fill(slug);
  await page.getByLabel("Organiser", { exact: true }).fill("Test Organiser");
  await page.getByLabel("City").fill("Lahore");
  await page.getByLabel("Date", { exact: true }).fill("2030-03-10");
  await page.getByLabel("Sign-up link").fill("https://example.com/sign-up");
  await page.getByLabel("Distance 1").fill("10K");
  await page.locator('[name="distance.0.km"]').fill("10");
  await page.locator('[name="distance.0.feeMin"]').fill("2500");
  await page.locator('[name="distance.0.feeMax"]').fill("3500");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page).toHaveURL(`/admin/races/${slug}?saved=1`);
  await expect(page.getByText("Saved.")).toBeVisible();

  await visitor.goto(`/races/${slug}`);
  await expect(visitor.getByRole("heading", { level: 1 })).toHaveText(`Test Race ${mark}`);
  await expect(visitor.getByRole("main")).toContainText("PKR 2,500 to 3,500");
  await expect(visitor.getByRole("link", { name: "Sign up on the organiser's page" })).toHaveAttribute("href", "https://example.com/sign-up");

  await page.getByLabel("Date", { exact: true }).fill("2030-03-17");
  await page.getByLabel("Distance 2").fill("Half marathon");
  await page.locator('[name="distance.1.km"]').fill("21.1");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.locator("form").getByText("Saved.")).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByRole("main")).toContainText("17 March 2030");
  await expect(visitor.getByRole("main")).toContainText("Half marathon");

  await page.getByLabel("Yes, delete this race").check();
  await page.getByRole("button", { name: "Delete this race" }).click();
  await expect(page.getByText("The race is deleted.")).toBeVisible();
  expect((await visitor.reload())!.status()).toBe(404);
});

test("the admin adds a club and a weekly run, and stops the run again", async ({ page, browser }) => {
  const mark = unique();
  const visitor = await (await browser.newContext()).newPage();
  await signIn(page, { role: "admin" });

  await page.goto("/admin/clubs/new");
  await page.getByLabel("Name").fill(`Test Club ${mark}`);
  await page.getByLabel("Address of the page").fill(`e2e-club-${mark}`);
  await page.getByLabel("Town or city").fill("Lahore");
  await page.getByLabel("About").fill("We run together.");
  await page.getByLabel("Website").fill("https://example.com");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();

  await page.goto("/admin/runs/new");
  await page.getByLabel("Club").selectOption(`Test Club ${mark}`);
  await page.getByLabel("Name").fill(`Test Run ${mark}`);
  await page.getByLabel("Day").selectOption("Saturday");
  await page.getByLabel("Start time").fill("06:30");
  await page.getByLabel("Area").fill("Test Area");
  await page.getByLabel("Meeting point").fill("Gate 4");
  await page.getByLabel("Fastest pace").fill("5:30");
  await page.getByLabel("Slowest pace").fill("6:45");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  const { id } = await one<{ id: string }>("select id from public.weekly_runs where title = $1", [`Test Run ${mark}`]);
  expect(await sessionsOf(id)).toHaveLength(4);

  await visitor.goto(`/clubs/e2e-club-${mark}`);
  await expect(visitor.getByRole("main")).toContainText("Every Saturday");
  await visitor.getByRole("link", { name: "See this run" }).click();
  await expect(visitor.getByRole("main")).toContainText("5:30 to 6:45 for each km");

  await page.goto(`/admin/runs/${id}`);
  await page.getByLabel("This run happens every week").uncheck();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await visitor.reload();
  await expect(visitor.getByText("This run is cancelled")).toBeVisible();
});

test("a club leader gets the club after the admin approves the claim", async ({ page, browser }) => {
  const club = await createClub();
  const run = await createWeeklyRun(club.id);
  const [today] = await sessionsOf(run.id);
  const leader = await signIn(page);

  await page.goto(`/clubs/${club.slug}`);
  await page.getByLabel("How do you help to run this club?").fill("I plan the weekly runs.");
  await page.getByRole("button", { name: "Claim this club" }).click();
  await expect(page.getByText("Your request is waiting for the admin.")).toBeVisible();
  await page.goto(`/runs/${today.id}`);
  await expect(page.getByText("For the club leader")).toHaveCount(0);

  const admin = await signInElsewhere(browser, { role: "admin" });
  await admin.page.goto("/admin/club-claims");
  const request = admin.page.getByRole("listitem").filter({ hasText: leader.handle });
  await expect(request).toContainText("I plan the weekly runs.");
  await request.getByRole("button", { name: "Approve" }).click();
  await expect(request.getByText("Approved", { exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByText("For the club leader")).toBeVisible();
  expect(await sql("select role from public.profiles where user_id = $1", [leader.id])).toEqual([{ role: "club_leader" }]);
});

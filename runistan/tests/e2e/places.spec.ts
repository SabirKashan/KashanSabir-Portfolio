import { expect, test } from "@playwright/test";
import { unique } from "./support/db";
import { signIn, signInElsewhere } from "./support/people";

test("anyone finds the best time for a small town by its name", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("combobox", { name: "Find your town" }).pressSequentially("chitr");
  const option = page.getByRole("option", { name: /Chitral/ });
  await expect(option).toBeVisible();
  expect((await option.boundingBox())!.height).toBeGreaterThanOrEqual(48);
  await option.click();
  await expect(page).toHaveURL("/best-time/chitral");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Best time to run in Chitral");
  await expect(page.getByText(/^Run at/)).toBeVisible();
});

test("the keyboard picks a town, and Urdu names work on both sites", async ({ page }) => {
  await page.goto("/ur/best-time");
  const field = page.getByRole("combobox");
  await field.pressSequentially("سکرد");
  await expect(page.getByRole("option")).toHaveCount(1);
  await field.press("ArrowDown");
  await field.press("Enter");
  await expect(page).toHaveURL("/ur/best-time/skardu");
  await page.goto("/best-time?town=" + encodeURIComponent("گلگت"));
  await expect(page).toHaveURL("/best-time/gilgit");
});

test("the search works without scripts, and says so when it knows no such place", async ({ browser }) => {
  const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
  await page.goto("/best-time");
  await page.getByLabel("Find your town").fill("gwadar");
  await page.getByRole("button", { name: "Show" }).click();
  await expect(page).toHaveURL("/best-time/gwadar");
  await page.goto("/best-time?town=Mirp");
  await expect(page.getByRole("heading", { name: "Did you mean one of these?" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Mirpur Khas" })).toBeVisible();
  await page.goto("/best-time?town=Atlantis");
  await expect(page.getByText("We do not know this place. Try the town nearest to it.")).toBeVisible();
});

test("the phone finds the nearest town, and its place is never sent", async ({ browser }) => {
  // A village in the hills north of Mansehra.
  const context = await browser.newContext({ permissions: ["geolocation"], geolocation: { latitude: 34.5432, longitude: 73.3456 } });
  const page = await context.newPage();
  const sent: string[] = [];
  page.on("request", (request) => sent.push(request.url() + (request.postData() ?? "")));
  await page.goto("/best-time");
  await page.getByRole("button", { name: "Find the town nearest to me" }).click();
  await expect(page).toHaveURL("/best-time/balakot");
  expect(sent.filter((text) => text.includes("34.54") || text.includes("73.34"))).toEqual([]);
});

test("a phone that keeps its place to itself gets a clear answer", async ({ page }) => {
  await page.goto("/best-time");
  await page.getByRole("button", { name: "Find the town nearest to me" }).click();
  await expect(page.getByText("We could not find where you are. Type the name of your town.")).toBeVisible();
});

test("a club from a village registers with the town next to it", async ({ page }) => {
  await signIn(page);
  await page.goto("/clubs/new");
  const name = `E2E Village Club ${unique()}`;
  await page.getByLabel("Name of the club").fill(name);
  await page.getByLabel("Town or city").fill("Mankiala");
  await page.getByLabel("Village or area").fill("Mankiala");
  await page.getByRole("button", { name: "Register the club" }).click();
  await expect(page.getByText("We do not know this town.")).toBeVisible();
  await page.getByLabel("Town or city").fill("gujar khan");
  await page.getByRole("button", { name: "Register the club" }).click();
  await expect(page).toHaveURL(/\/manage\?saved=1$/);
  await page.goto(page.url().replace(/\/manage.*/, ""));
  await expect(page.getByRole("main")).toContainText("Mankiala, Gujar Khan");
});

test("a race from a small town reaches the site after the admin has checked it", async ({ page, browser }) => {
  test.slow();
  await signIn(page);
  await page.goto("/races");
  await page.getByRole("main").getByRole("link", { name: "Add a race" }).click();
  await expect(page).toHaveURL("/races/new");
  const name = `e2e race ${unique()}`;
  await page.getByLabel("Name of the race").fill(name);
  await page.getByLabel("Town or city").fill("Skardu");
  await page.getByLabel("Date").fill("2031-05-04");
  await page.getByLabel("Link").fill("https://example.com/race");
  await page.getByLabel("More about the race").fill("Call 0300 1234567");
  await page.getByRole("button", { name: "Send the race" }).click();
  await expect(page.getByText("Take the phone number or email out of the text.")).toBeVisible();
  await page.getByLabel("More about the race").fill("5K and 10K, free.");
  await page.getByRole("button", { name: "Send the race" }).click();
  await expect(page.getByText("Thank you. The admin checks the race")).toBeVisible();
  const mine = page.getByRole("listitem").filter({ hasText: name });
  await expect(mine).toContainText("Waiting");

  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto("/races");
  await expect(visitor.getByText(name)).toHaveCount(0);

  const admin = (await signInElsewhere(browser, { role: "admin" })).page;
  await admin.goto("/admin/race-requests");
  const request = admin.getByRole("listitem").filter({ hasText: name });
  await expect(request).toContainText("Skardu");
  await request.getByRole("link", { name: "Make its page" }).click();
  await expect(admin.getByLabel("City")).toHaveValue("Skardu");
  await expect(admin.getByLabel("Date", { exact: true })).toHaveValue("2031-05-04");
  await expect(admin.getByText("5K and 10K, free.")).toBeVisible();
  await admin.getByLabel("Organiser", { exact: true }).fill("Test Organiser");
  await admin.getByLabel("Distance 1").fill("5K");
  await admin.getByRole("button", { name: "Save" }).click();
  await expect(admin).toHaveURL(/\/admin\/races\/e2e-race-.*saved=1/);

  await visitor.goto("/races?city=skardu");
  await expect(visitor.getByRole("link", { name })).toBeVisible();
  await page.reload();
  await expect(mine).toContainText("On the site");
});

test("the home page starts with the town of the person who is signed in", async ({ page }) => {
  await signIn(page);
  await page.goto("/settings");
  await page.getByLabel("Town or city").fill("Hunza");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await page.goto("/");
  await expect(page.locator(".board li").first()).toContainText("Hunza (Karimabad)");
});

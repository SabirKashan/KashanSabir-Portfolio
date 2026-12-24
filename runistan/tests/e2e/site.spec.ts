import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { createClub, createRace, createWeeklyRun } from "./support/db";
import { supabaseKey } from "./support/setup";

test("home shows the next race and today's runs on a small phone", async ({ page }) => {
  const race = await createRace({ daysAgo: -1 });
  const run = await createWeeklyRun((await createClub()).id);
  await page.goto("/");
  const next = page.locator("section").filter({ hasText: "Next race" }).locator("article");
  await expect(next).toContainText(race.name);
  await expect(next).toContainText("1 day to go");
  await expect(page.locator("section").filter({ hasText: "Runs today and tomorrow" }).getByRole("link", { name: run.title })).toBeVisible();
  await expect(page.getByLabel("Your name or bib number")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

const structuredData = async (page: Page) =>
  JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!) as Record<string, unknown>;

test("race pages have SportsEvent data and club pages have SportsClub data", async ({ page }) => {
  await page.goto("/races/byd-karachi-marathon-2027");
  expect(await structuredData(page)).toMatchObject({
    "@type": "SportsEvent",
    name: "BYD Karachi Marathon 2027",
    startDate: "2027-01-03",
    location: { "@type": "Place", address: { addressLocality: "Karachi", addressCountry: "PK" } },
    organizer: { name: "Sports in Pakistan" },
  });
  await page.goto("/clubs/margalla-trail-runners");
  expect(await structuredData(page)).toMatchObject({ "@type": "SportsClub", name: "Margalla Trail Runners" });
});

test("every page has its own preview image", async ({ page }) => {
  const paths = ["/", "/races", "/races/lahore-marathon-2027", "/races/islamabad-marathon-2027", "/runs", "/clubs", "/clubs/run-karachi-run", "/results", "/best-time/lahore", "/best-time/karachi"];
  const images = new Set<string>();
  for (const at of paths) {
    await page.goto(at);
    const url = await page.locator('meta[property="og:image"]').getAttribute("content");
    images.add((await (await page.request.get(url!)).body()).toString("base64"));
  }
  expect(images.size).toBe(paths.length);
});

test("the language switch opens the same page, and the choice is kept", async ({ page }) => {
  await page.goto("/races/lahore-marathon-2027");
  await page.getByRole("link", { name: "اردو" }).click();
  await expect(page).toHaveURL("/ur/races/lahore-marathon-2027");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.goto("/runs");
  await expect(page).toHaveURL("/ur/runs");
  await page.getByRole("link", { name: "English" }).click();
  await expect(page).toHaveURL("/runs");
});

test("an address that looks like a file is not a page", async ({ request }) => {
  for (const at of ["/old-logo.png", "/.env", "/wp-login.php", "/ur/old-logo.png"]) {
    expect((await request.get(at)).status(), at).toBe(404);
  }
});

test("the calendar file holds the race day", async ({ page }) => {
  await page.goto("/races/lahore-marathon-2027");
  const file = await page.request.get("/calendar/lahore-marathon-2027.ics");
  expect(file.headers()["content-type"]).toContain("text/calendar");
  expect(await file.text()).toContain("DTSTART;VALUE=DATE:20270131");
});

test("no key and no database address is in the browser code", async () => {
  const folder = path.resolve(".next/static");
  const files = (await readdir(folder, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile());
  expect(files.length).toBeGreaterThan(5);
  const secrets = ["sb_secret_", "service_role", "SUPABASE_", "OPEN_METEO", "supabase", supabaseKey, "eyJhbGciOi"];
  for (const file of files) {
    const text = await readFile(path.join(file.parentPath, file.name), "utf8");
    for (const secret of secrets) expect(text.includes(secret), `${secret} in ${file.name}`).toBe(false);
  }
});

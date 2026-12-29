import { expect, test, type APIRequestContext } from "@playwright/test";
import { hasReadyPage } from "../../src/lib/visitor-pages";
import { createChallenge, createRace, runChallenge, unique } from "./support/db";
import { createWorld, visitorPages } from "./support/pages";
import { signIn } from "./support/people";
import { appUrl, cachedAppUrl } from "./support/setup";

/**
 * These tests look at the app with its ready-made pages. Sign-in happens on the other one, with the same
 * cookies. They run one after another, because a change in one test throws away the pages of all.
 */
test.describe.configure({ mode: "default" });

const at = (path: string) => `${cachedAppUrl}${path}`;
const kept = async (request: APIRequestContext, path: string) => {
  const response = await request.get(at(path));
  return { status: response.status(), cache: response.headers()["x-nextjs-cache"], rule: response.headers()["cache-control"], text: await response.text() };
};

test("a visitor gets a ready-made page, in both languages, and never an old one", async ({ request }) => {
  for (const path of ["/", "/ur", "/races", "/ur/races", "/clubs", "/best-time/lahore", "/ur/best-time/lahore", "/runs", "/about"]) {
    await kept(request, path);
    const page = await kept(request, path);
    expect(page.status, path).toBe(200);
    expect(page.cache, path).toBe("HIT");
    const [fresh, late] = /s-maxage=(\d+), stale-while-revalidate=(\d+)/.exec(page.rule)!.slice(1).map(Number);
    expect(fresh + late, path).toBeLessThanOrEqual(900);
    expect(page.text, path).toContain(path.startsWith("/ur") ? '<html lang="ur"' : '<html lang="en"');
    // The address of the page is its own, not the one of the copy.
    expect(page.text, path).not.toMatch(/(href|content)="[^"]*\/visitor/);
  }
  // Neither the copy itself nor a page with a filter comes ready-made.
  expect((await kept(request, "/visitor/races")).status).toBe(404);
  expect((await kept(request, "/ur/visitor")).status).toBe(404);
  expect((await kept(request, "/races?city=lahore")).cache).toBeUndefined();
  expect((await kept(request, "/races/no-such-race")).status).toBe(404);
});

test("every page for visitors works, and says the same as a page that is made for the visit", async ({ request }) => {
  const world = await createWorld();
  /** The titles, the language, and what Google reads about the page. */
  const parts = (html: string) =>
    [/<html [^>]*?dir="\w+"/, /<title>.*?<\/title>/, /<h1.*?<\/h1>/, /<link rel="canonical"[^>]*>/, /<meta name="robots"[^>]*>/].map((part) =>
      part.exec(html.replaceAll("<!-- -->", ""))?.[0].replaceAll(cachedAppUrl, appUrl),
    );
  let ready = 0;
  for (const [name, addressOf] of Object.entries(visitorPages)) {
    const { pathname, search, searchParams } = new URL(addressOf(world), appUrl);
    for (const prefix of ["", "/ur"]) {
      const path = `${prefix}${prefix && pathname === "/" ? "" : pathname}${search}`;
      const page = await kept(request, path);
      expect(page.status, `${name}: ${path}`).toBe(200);
      expect(page.cache !== undefined, `${name}: ${path}`).toBe(hasReadyPage(pathname, searchParams));
      expect(parts(page.text), `${name}: ${path}`).toEqual(parts(await (await request.get(`${appUrl}${path}`)).text()));
      if (page.cache) ready++;
    }
  }
  expect(ready).toBeGreaterThan(40);
});

test("someone with an account never gets the page of a visitor, and a visitor never gets theirs", async ({ page, request }) => {
  const person = await signIn(page, { name: `Private Person ${unique()}` });
  for (const path of ["/", "/clubs/new", "/races/new", "/league"]) {
    const mine = await kept(page.request, path);
    expect(mine.cache, path).toBeUndefined();
    expect(mine.rule, path).toContain("no-store");
    const theirs = await kept(request, path);
    expect(theirs.text, path).not.toContain(person.name);
    expect(theirs.text, path).not.toContain(person.handle);
  }
  await page.goto(at("/clubs/new"));
  await expect(page.getByLabel("Name")).toBeVisible();
  expect((await kept(request, "/clubs/new")).text).toContain("/sign-in");
});

test("a change by the admin shows at once", async ({ page, request }) => {
  const race = await createRace({ daysAgo: -30 });
  await signIn(page, { role: "admin" });
  const path = `/races/${race.slug}`;
  await kept(request, path);
  expect((await kept(request, path)).cache).toBe("HIT");

  await page.goto(at(`/admin/races/${race.slug}`));
  await page.getByLabel("Name").fill("A Better Name For This Race");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.locator("form").getByText("Saved.")).toBeVisible();
  expect((await kept(request, path)).text).toContain("A Better Name For This Race");
  expect((await kept(request, "/races")).text).toContain("A Better Name For This Race");

  await page.getByLabel("Yes, delete this race").check();
  await page.getByRole("button", { name: "Delete this race" }).click();
  await expect(page.getByText("The race is deleted.")).toBeVisible();
  expect((await kept(request, path)).status).toBe(404);
});

test("a name disappears at once when the profile becomes private, and when the account is deleted", async ({ page, request }) => {
  const challenge = await createChallenge();
  const path = `/challenges/${challenge.slug}`;
  const name = `Public Runner ${unique()}`;
  const runner = await signIn(page, { name, isPublic: true });
  await runChallenge(challenge.id, runner.id, 5);
  await kept(request, path);
  const before = await kept(request, path);
  expect(before.cache).toBe("HIT");
  expect(before.text.includes(name)).toBe(true);

  const show = async (who: "Only me" | "Everyone") => {
    await page.goto(at("/settings"));
    await page.getByLabel(who).check();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Saved.")).toBeVisible();
  };
  await show("Only me");
  expect((await kept(request, path)).text.includes(name)).toBe(false);
  await show("Everyone");
  expect((await kept(request, path)).text.includes(name)).toBe(true);

  await page.goto(at("/settings"));
  await page.locator("summary").click();
  await page.getByLabel("Yes, delete my account").check();
  await page.getByRole("button", { name: "Delete my account" }).click();
  await expect(page).toHaveURL(at("/sign-in?deleted=1"));
  expect((await kept(request, path)).text.includes(name)).toBe(false);
});

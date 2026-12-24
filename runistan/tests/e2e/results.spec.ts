import { expect, test, type Page } from "@playwright/test";
import { claim, createRace, createResult, one, sql, unique } from "./support/db";
import { createPerson, signIn, signInElsewhere } from "./support/people";
import { supabaseKey, supabaseUrl } from "./support/setup";
import { pngSize } from "./support/png";

const chooseFile = (page: Page, text: string) =>
  page.getByLabel("CSV file").setInputFiles({ name: "results.csv", mimeType: "text/csv", buffer: Buffer.from(text) });

test("a file with 500 rows and 5 broken rows imports 495 and lists the 5 errors", async ({ page }) => {
  const race = await createRace();
  const mark = unique();
  const clock = (seconds: number) => new Date(seconds * 1000).toISOString().slice(11, 19);
  const rows = Array.from({ length: 500 }, (_, i) => {
    const seconds = 45 * 60 + i * 7;
    return [i + 1, `Runner ${mark} ${i + 1}`, i % 3 ? "M" : "F", i % 2 ? "5K" : "10K", clock(seconds), clock(seconds + 12), i + 1, i + 1];
  });
  // The first row of the file holds the column names, so the first runner is in row 2.
  const broken = { 12: [1, ""], 77: [4, "25 minutes"], 250: [3, "Kids race"], 333: [2, "unknown"], 499: [0, rows[0][0]] } as const;
  for (const [row, [column, value]] of Object.entries(broken)) rows[Number(row) - 2][column] = value;
  rows[497][3] = rows[0][3]; // Row 499 has the bib of row 2, in the same distance.
  const csv = ["bib,name,gender,distance,chip_time,gun_time,overall_rank,gender_rank", ...rows.map((row) => row.join(","))].join("\n");

  await signIn(page, { role: "admin" });
  await page.goto("/admin/import");
  await page.getByLabel("Race").selectOption({ label: await optionFor(page, race.name) });
  await chooseFile(page, csv);
  await page.getByLabel("The organiser has agreed").check();
  await page.getByRole("button", { name: "Check the file" }).click();

  await expect(page.getByText("495 results are ready to save")).toBeVisible();
  await expect(page.getByText("5 rows have errors and will be left out")).toBeVisible();
  await expect(page.getByRole("rowheader")).toHaveText(Object.keys(broken));
  await expect(page.getByRole("row", { name: /^12 / })).toContainText("The name is missing");
  await expect(page.getByRole("row", { name: /^250 / })).toContainText("We do not import those");
  await expect(page.getByRole("row", { name: /^499 / })).toContainText("Bib 1 is already in row 2");
  expect(await one("select count(*)::int as saved from public.results where race_id = $1", [race.id])).toEqual({ saved: 0 });

  await page.getByRole("button", { name: "Save 495 results" }).click();
  await expect(page.getByText("495 results are saved.")).toBeVisible();
  await expect(page.getByRole("rowheader")).toHaveText(Object.keys(broken));
  expect(await one("select count(*)::int as saved from public.results where race_id = $1", [race.id])).toEqual({ saved: 495 });

  await page.goto(`/results?q=${encodeURIComponent(`Runner ${mark} 400`)}`);
  await expect(page.getByRole("link", { name: `Runner ${mark} 400` })).toBeVisible();
});

const optionFor = async (page: Page, name: string) => (await page.getByRole("option", { name }).textContent())!;

test("two runners cannot claim the same result", async ({ page, browser }) => {
  const race = await createRace();
  const result = await createResult(race);
  const path = `/results/${result.id}`;
  const thisIsMe = { name: "This is me" };

  await signIn(page);
  const second = await signInElsewhere(browser);
  await Promise.all([page.goto(path), second.page.goto(path)]);
  await page.getByRole("button", thisIsMe).click();
  await expect(page.getByText("You asked for this result. The admin will check it.")).toBeVisible();

  // The second runner still has the page open with the button on it.
  await second.page.getByRole("button", thisIsMe).click();
  await expect(second.page.getByText("Another runner has claimed this result.")).toBeVisible();
  await expect(second.page.getByRole("button", thisIsMe)).toHaveCount(0);
  expect(await sql("select 1 from public.result_claims where result_id = $1", [result.id])).toHaveLength(1);
});

test("an approved claim puts the result, the best time and the share card on the runner's page", async ({ page, browser }) => {
  const race = await createRace();
  const result = await createResult(race, { chip: 1498 });
  const runner = await signIn(page);
  await page.goto(`/results/${result.id}`);
  await page.getByRole("button", { name: "This is me" }).click();
  await expect(page.getByText("The admin will check it.")).toBeVisible();

  await page.goto(`/r/${runner.handle}`);
  await expect(page.getByRole("main")).toContainText("Waiting for the admin");
  await expect(page.getByRole("main")).toContainText("0 races finished");

  const admin = await signInElsewhere(browser, { role: "admin" });
  await admin.page.goto("/admin/claims");
  const request = admin.page.getByRole("listitem").filter({ hasText: runner.handle });
  await request.getByRole("button", { name: "Approve" }).click();
  await expect(request.getByText("Approved", { exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("main")).toContainText("1 race finished");
  await expect(page.getByRole("definition").first()).toHaveText("24:58");
  const picture = page.getByRole("img", { name: `Share card with 24:58 at ${race.name}` });
  await expect(picture).toBeVisible();
  const card = await page.request.get((await picture.getAttribute("src"))!);
  expect(card.headers()["content-type"]).toBe("image/png");
  expect(pngSize(await card.body())).toEqual({ width: 1080, height: 1920 });

  // The page is private, so nobody else gets the card.
  const visitor = await browser.newContext();
  expect((await visitor.request.get(`/share/${result.id}`)).status()).toBe(404);
});

test("a hidden result cannot be found anywhere, also not by its old link", async ({ page, browser }) => {
  const race = await createRace();
  const result = await createResult(race);
  const owner = await signInElsewhere(browser, { isPublic: true });
  await claim(result.id, owner.person.id);

  const places = {
    search: `/results?q=${encodeURIComponent(result.name)}`,
    bib: `/results?q=${result.bib}`,
    race: `/races/${race.slug}`,
    profile: `/r/${owner.person.handle}`,
    link: `/results/${result.id}`,
    urduLink: `/ur/results/${result.id}`,
  };
  // Some pages say what someone looked for, so this looks for the link to the result and for its time.
  const holdsResult = async (viewer: Page, path: string) => {
    const answer = await viewer.goto(path);
    const text = await viewer.content();
    return answer!.status() === 200 && (text.includes(result.id) || text.includes("24:58"));
  };
  for (const [name, path] of Object.entries(places)) expect(await holdsResult(page, path), name).toBe(true);
  for (const path of [`/og/en/result/${result.id}`, `/share/${result.id}`]) expect((await page.request.get(path)).status()).toBe(200);

  // Anyone can ask, without an account.
  await page.goto(places.link);
  await page.locator("summary").click();
  await page.getByLabel("Why should we hide it?").fill("I do not want my name here.");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Thank you. The admin will check your request.")).toBeVisible();

  // The admin hides it with one tap.
  const admin = await signInElsewhere(browser, { role: "admin" });
  await admin.page.goto("/admin/hide-requests");
  const request = admin.page.getByRole("listitem").filter({ hasText: result.name });
  await expect(request).toContainText("I do not want my name here.");
  await request.getByRole("button", { name: "Hide this result" }).click();
  await expect(request.getByText("Hidden", { exact: true })).toBeVisible();

  for (const viewer of [page, owner.page]) {
    for (const [name, path] of Object.entries(places)) expect(await holdsResult(viewer, path), name).toBe(false);
    for (const path of [places.link, places.urduLink, `/og/en/result/${result.id}`, `/share/${result.id}`]) {
      expect((await viewer.request.get(path)).status(), path).toBe(404);
    }
  }

  // The database gives it to nobody either.
  for (const table of [`results?id=eq.${result.id}`, `results?race_id=eq.${race.id}`]) {
    const answer = await fetch(`${supabaseUrl}/rest/v1/${table}`, { headers: { apikey: supabaseKey } });
    expect(await answer.text()).not.toContain(result.id);
  }
});

test("reviews open after the race, for finishers, and show after the admin approves them", async ({ page, browser }) => {
  const race = await createRace();
  const result = await createResult(race);
  const words = `Good marshals ${unique()}.`;

  const finisher = await signIn(page);
  await page.goto(`/races/${race.slug}`);
  await expect(page.getByText("Only runners with an approved result in this race can review it.")).toBeVisible();
  await claim(result.id, finisher.id);
  await page.reload();
  for (const [i, score] of ["Course", "Water", "Timing", "Medal", "Value"].entries()) {
    await page.getByRole("group", { name: score }).getByText(String(5 - i), { exact: true }).click();
  }
  await page.getByLabel("Anything to add?").fill(words);
  await page.getByRole("button", { name: "Send my review" }).click();
  await expect(page.getByText("Your review is waiting for the admin.")).toBeVisible();

  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(`/races/${race.slug}`);
  await expect(visitor.getByText("There are no reviews yet.")).toBeVisible();

  const admin = await signInElsewhere(browser, { role: "admin" });
  await admin.page.goto("/admin/reviews");
  const review = admin.page.getByRole("listitem").filter({ hasText: words });
  await review.getByRole("button", { name: "Approve" }).click();
  await expect(review.getByText("Approved", { exact: true })).toBeVisible();

  await visitor.reload();
  await expect(visitor.getByText(words)).toBeVisible();
  await expect(visitor.getByText("We show an average from 5 reviews on.")).toBeVisible();

  // Four more reviews make five, and then there is an average.
  for (let i = 0; i < 4; i++) {
    const other = await createPerson();
    await claim((await createResult(race)).id, other.id);
    await sql(
      `insert into public.race_reviews (race_id, user_id, course, water, timing, medal, value, status)
       values ($1, $2, 4, 4, 4, 4, 4, 'approved')`,
      [race.id, other.id],
    );
  }
  await visitor.reload();
  await expect(visitor.getByText("Average of 5 reviews")).toBeVisible();
  await expect(visitor.locator(".bib").filter({ hasText: "Average of 5 reviews" }).getByRole("definition").first()).toHaveText("4.2");
});

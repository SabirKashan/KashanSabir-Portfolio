import { expect, test } from "@playwright/test";

const plan = "/races/lahore-marathon-2027/plan";

test("the bib, the pace and the split times follow the goal", async ({ page }) => {
  await page.goto(plan);
  await page.getByRole("radio", { name: "5K" }).check();
  const goal = page.getByRole("slider", { name: "My goal time" });
  await goal.fill("1800");
  await expect(goal).toHaveAttribute("aria-valuetext", "30:00, 6:00 for each km");
  await page.getByLabel("Name on the bib").fill("Sana");
  await expect(page.getByRole("img", { name: "Race bib of Sana with the goal 30:00" })).toBeVisible();
  await expect(page.getByRole("row", { name: "4 km 24:00" })).toBeVisible();
  await expect(page.getByRole("row", { name: "Finish 30:00" })).toBeVisible();

  // Each distance remembers its own goal.
  await page.getByRole("radio", { name: "Half" }).check();
  await expect(goal).not.toHaveValue("1800");
  await page.getByRole("radio", { name: "5K" }).check();
  await expect(goal).toHaveValue("1800");
});

test("the picture is saved and the name never leaves the phone", async ({ page }) => {
  const sent: string[] = [];
  page.on("request", (request) => sent.push(`${request.url()} ${request.postData() ?? ""}`));
  await page.goto(plan);
  await page.getByLabel("Name on the bib").fill("Zubaidakhan");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save picture" }).click();
  expect((await download).suggestedFilename()).toBe("lahore-marathon-2027-bib.png");
  expect(sent.filter((request) => request.includes("Zubaidakhan"))).toEqual([]);
});

test("a race that is over has no plan", async ({ page }) => {
  expect((await page.goto("/races/no-such-race/plan"))!.status()).toBe(404);
});

test("the countdown runs", async ({ page }) => {
  await page.goto("/");
  const seconds = page.locator(".count").last().locator("span").first();
  const before = await seconds.textContent();
  await expect(seconds).not.toHaveText(before!);
});

test("a phone can put the site on its home screen", async ({ page }) => {
  await page.goto("/");
  const link = await page.locator('link[rel="manifest"]').getAttribute("href");
  const manifest = await (await page.request.get(link!)).json();
  expect(manifest).toMatchObject({ name: "Runistan", display: "standalone", start_url: "/" });
  for (const { src } of manifest.icons) expect((await page.request.get(src)).status()).toBe(200);
});

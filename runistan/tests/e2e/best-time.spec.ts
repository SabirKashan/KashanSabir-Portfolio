import { expect, test } from "@playwright/test";

// The answers come from support/open-meteo.mts: clean air in Islamabad at 3 PM and air above the limit
// at night, only bad air in Lahore, and no answer at all for Karachi.
const prayers = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];

test("the best hour is suggested, and an hour above the limit never is", async ({ page }) => {
  await page.goto("/best-time/islamabad");
  await expect(page.getByText(/^Run at 3 PM( tomorrow)?\.$/)).toBeVisible();
  await expect(page.getByText("The air is cleanest then.")).toBeVisible();
  const lastHourOfTheNight = page.getByRole("listitem").filter({ hasText: /^5 AM/ });
  await expect(lastHourOfTheNight).toContainText("Do not run outside");
  await expect(page.getByText("General guide, not medical advice.")).toBeVisible();
  for (const prayer of prayers) await expect(page.getByRole("listitem").filter({ hasText: prayer })).toBeVisible();
});

test("when every hour is above the limit, the answer is to stay inside", async ({ page }) => {
  await page.goto("/best-time/lahore");
  await expect(page.getByText("Run indoors or rest today.")).toBeVisible();
  await expect(page.getByText(/^Run at/)).toHaveCount(0);
});

test("the page still works when Open-Meteo is down", async ({ page }) => {
  expect((await page.goto("/best-time/karachi"))!.status()).toBe(200);
  await expect(page.getByText("We cannot get the air and weather data right now.")).toBeVisible();
  await expect(page.getByText(/^Run at/)).toHaveCount(0);
  for (const prayer of prayers) await expect(page.getByRole("listitem").filter({ hasText: prayer })).toBeVisible();
});

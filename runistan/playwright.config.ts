import { defineConfig } from "@playwright/test";
import { appUrl, cachedAppUrl, readerSecret, readerUrl, weatherUrl } from "./tests/e2e/support/setup";

const env = {
  OPEN_METEO_FORECAST_URL: weatherUrl,
  OPEN_METEO_AIR_QUALITY_URL: weatherUrl,
  ANTHROPIC_BASE_URL: readerUrl,
  ANTHROPIC_API_KEY: "test",
  READER_SECRET: readerSecret,
};

/** The browser tests use the built app and the local Supabase. The README says how to run them. */
export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/support/clean-up.ts",
  globalTeardown: "./tests/e2e/support/clean-up.ts",
  fullyParallel: true,
  workers: 3,
  timeout: 45_000,
  forbidOnly: !!process.env.CI,
  reporter: "list",
  use: {
    baseURL: appUrl,
    // A small Android phone, because most runners have one.
    viewport: { width: 360, height: 740 },
    isMobile: true,
    hasTouch: true,
    locale: "en-GB",
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: "node tests/e2e/support/open-meteo.mts",
      url: `${weatherUrl}/v1/forecast?latitude=33.6844`,
      env: { PORT: new URL(weatherUrl).port },
    },
    {
      command: "node tests/e2e/support/claude.mts",
      url: readerUrl,
      env: { PORT: new URL(readerUrl).port },
    },
    {
      command: `npx next start -p ${new URL(appUrl).port}`,
      url: `${appUrl}/robots.txt`,
      // Most tests put their data straight into the database, so this app keeps no pages.
      env: { ...env, SITE_URL: appUrl, PAGE_CACHE: "off" },
    },
    {
      // The app as visitors get it. Only ready-pages.spec.ts uses it.
      command: `npx next start -p ${new URL(cachedAppUrl).port}`,
      url: `${cachedAppUrl}/robots.txt`,
      env: { ...env, SITE_URL: cachedAppUrl, PAGE_CACHE: "" },
    },
  ],
});

import { loadEnvFile } from "node:process";

/**
 * The addresses for the browser tests. The app runs on another port than "npm run dev", so both can
 * run at the same time.
 */
loadEnvFile(".env.local");

export const appUrl = "http://localhost:3100";
/** The same app with its ready-made pages. Both share their cookies, because only the port differs. */
export const cachedAppUrl = "http://localhost:3101";
export const weatherUrl = "http://127.0.0.1:3998";
export const readerUrl = "http://127.0.0.1:3997";
/** Signs readings in the tests only. The live secret is another one. */
export const readerSecret = "only-for-the-browser-tests-on-this-computer";
export const mailUrl = process.env.E2E_MAIL_URL ?? "http://127.0.0.1:54324";
export const databaseUrl = process.env.E2E_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
export const supabaseUrl = process.env.SUPABASE_URL ?? "";
export const supabaseKey = process.env.SUPABASE_PUBLISHABLE_KEY ?? "";

for (const url of [databaseUrl, supabaseUrl, mailUrl]) {
  if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) {
    throw new Error("The browser tests write test data, so they only run with a local Supabase.");
  }
}

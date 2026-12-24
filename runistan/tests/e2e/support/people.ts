import { expect, type Browser, type Page } from "@playwright/test";
import { one, unique } from "./db";
import { appUrl, mailUrl, supabaseKey, supabaseUrl } from "./setup";

export interface Person {
  id: string;
  email: string;
  name: string;
  handle: string;
}

interface About {
  name?: string;
  adult?: boolean | null;
  isPublic?: boolean;
  role?: "runner" | "admin";
}

export const newEmail = () => `e2e-${unique()}@example.test`;

/** The sign-in link in the newest email to this address. */
export async function linkFor(email: string): Promise<string> {
  let link = "";
  await expect(async () => {
    const found = await fetch(`${mailUrl}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`);
    const { messages } = (await found.json()) as { messages: { ID: string }[] };
    expect(messages).not.toHaveLength(0);
    const message = await fetch(`${mailUrl}/api/v1/message/${messages[0].ID}`);
    const { HTML } = (await message.json()) as { HTML: string };
    link = /href="([^"]*token_hash=[^"]*)"/.exec(HTML)![1].replaceAll("&amp;", "&");
  }).toPass({ timeout: 15_000 });
  return link;
}

async function fillProfile(id: string, { name, adult = true, isPublic = false, role = "runner" }: About, email: string): Promise<Person> {
  const profile = await one<{ handle: string; name: string }>(
    `update public.profiles set display_name = $2, is_adult = $3, is_public = $4, role = $5
     where user_id = $1 returning handle, display_name as name`,
    [id, name ?? `Runner ${unique()}`, adult, isPublic, role],
  );
  return { id, email, ...profile };
}

/** Makes an account and signs in with the link from a real email. */
export async function signIn(page: Page, about: About = {}): Promise<Person> {
  const email = newEmail();
  const goBackTo = encodeURIComponent(`${appUrl}/auth/callback?next=/me`);
  const sent = await fetch(`${supabaseUrl}/auth/v1/otp?redirect_to=${goBackTo}`, {
    method: "POST",
    headers: { apikey: supabaseKey, "content-type": "application/json" },
    body: JSON.stringify({ email, create_user: true }),
  });
  if (!sent.ok) throw new Error(`No sign-in link: ${await sent.text()}`);
  const { id } = await one<{ id: string }>("select id from auth.users where email = $1", [email]);
  const person = await fillProfile(id, about, email);
  await page.goto(await linkFor(email));
  await expect(page).toHaveURL(`/r/${person.handle}`);
  return person;
}

/** A second person with a browser of their own. */
export async function signInElsewhere(browser: Browser, about: About = {}): Promise<{ page: Page; person: Person }> {
  const page = await (await browser.newContext()).newPage();
  return { page, person: await signIn(page, about) };
}

/** An account that only exists in the database, for tests that do not look through its eyes. */
export async function createPerson(about: About = {}): Promise<Person> {
  const email = newEmail();
  const { id } = await one<{ id: string }>("insert into auth.users (id, email) values (gen_random_uuid(), $1) returning id", [email]);
  return fillProfile(id, about, email);
}


import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { adminPages, createWorld, giveRole, runnerPages, visitorPages, type World } from "./support/pages";
import { signIn, type Person } from "./support/people";
import { pngSize } from "./support/png";
import { appUrl } from "./support/setup";

const languages = [
  { lang: "en", dir: "ltr", prefix: "" },
  { lang: "ur", dir: "rtl", prefix: "/ur" },
] as const;
type Language = (typeof languages)[number];

/** Opens a page and checks what has to be right on every page of the app. */
async function checkPage(page: Page, path: string, { lang, dir, prefix }: Language) {
  const problems: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") problems.push(message.text());
  });
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400) problems.push(`${response.status()} ${response.url()}`);
  });

  const answer = await page.goto(prefix + (path === "/" && prefix ? "" : path));
  expect(answer!.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("lang", lang);
  await expect(page.locator("html")).toHaveAttribute("dir", dir);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await page.waitForLoadState("networkidle");

  const found = await page.evaluate(() => {
    const isShown = (element: Element) => element.checkVisibility() && element.getBoundingClientRect().width > 1;
    const wide = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    const small = [...document.querySelectorAll("button, .button, select, textarea, input:not([type=radio], [type=checkbox], [type=hidden])")]
      .filter(isShown)
      .filter((element) => element.getBoundingClientRect().height < 48)
      .map((element) => element.outerHTML.slice(0, 120));
    const mainButtons = [...document.querySelectorAll(".button-main")].filter(isShown).length;

    // English words on an Urdu page have to be marked as English, or somebody forgot to translate them.
    // Web and email addresses, and the code on a ticket, are the same in every language.
    const english: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const parent = walker.currentNode.parentElement!;
      if (parent.closest("script, style, option, textarea, [lang=en]")?.matches(":not(html)") || !parent.checkVisibility()) continue;
      const words = walker.currentNode.textContent!.replace(/\S+[@/.:]\S+|\b(?=\w*\d)[0-9A-F]{6,}\b/gi, "").match(/[A-Za-z]{3,}/g);
      if (words) english.push(...words);
    }
    return { wide, width: window.innerWidth, small, mainButtons, english };
  });
  expect(found.width, "the page is as wide as the phone").toBe(360);
  expect(found.wide, "no sideways scrolling").toBe(0);
  expect(found.small, "every button and field is at least 48 px tall").toEqual([]);
  expect(found.mainButtons, "one main action on a screen").toBeLessThanOrEqual(1);
  if (lang === "ur") expect(found.english.filter((word) => !["AQI", "CSV", "PNG", "JPEG", "WebP", "SHA", "Supabase", "Vercel", "Open", "Meteo", "GeoNames", "Anthropic", "Claude"].includes(word)), "English on an Urdu page").toEqual([]);

  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ html }) => html).join(" | ")}`)).toEqual([]);
  expect(problems).toEqual([]);
}

for (const language of languages) {
  test.describe(`in ${language.lang}`, () => {
    let world: World;

    test.describe("a visitor", () => {
      test.beforeAll(async () => {
        world = await createWorld();
      });
      for (const [name, pathOf] of Object.entries(visitorPages)) {
        test(`sees ${name}`, async ({ page }) => {
          await checkPage(page, pathOf(world), language);
          const image = await page.locator('meta[property="og:image"]').getAttribute("content");
          expect(image).toContain(`${appUrl}/og/${language.lang}/`);
          const answer = await page.request.get(image!);
          expect(answer.headers()["content-type"]).toBe("image/png");
          expect(pngSize(await answer.body())).toEqual({ width: 1200, height: 630 });
        });
      }

      test("sees a page that does not exist", async ({ page }) => {
        const answer = await page.goto(`${language.prefix}/no-such-page`);
        expect(answer!.status()).toBe(404);
        await expect(page.locator("html")).toHaveAttribute("dir", language.dir);
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
      });
    });

    for (const role of ["runner", "admin"] as const) {
      test.describe(`a signed-in ${role}`, () => {
        let context: BrowserContext;
        let me: Person;
        test.beforeAll(async ({ browser }) => {
          context = await browser.newContext();
          me = await signIn(await context.newPage(), { role });
          world = await createWorld();
          await giveRole(world, me);
        });
        test.afterAll(() => context.close());

        const pages = role === "admin" ? adminPages.map((path) => [path, () => path] as const) : Object.entries(runnerPages);
        for (const [name, pathOf] of pages) {
          test(`sees ${name}`, async () => {
            await checkPage(await context.newPage(), pathOf({ ...world, me }), language);
          });
        }
      });
    }
  });
}

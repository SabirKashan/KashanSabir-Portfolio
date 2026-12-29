import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { hasReadyPage } from "@/lib/visitor-pages";

const ready = (address: string) => {
  const url = new URL(address, "https://example.test");
  return hasReadyPage(url.pathname, url.searchParams);
};

describe("the ready-made pages", () => {
  it("are exactly the pages under app/[locale]/visitor", () => {
    const folder = "src/app/[locale]/visitor";
    const pages = readdirSync(folder, { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith("page.tsx"))
      .map((file) => `/${file.replace(/\/?page\.tsx$/, "").replace(/\[\w+\]/g, "some-thing")}`);
    expect(pages.length).toBeGreaterThan(15);
    for (const page of pages) expect(ready(page), page).toBe(true);
  });

  it("never include a page about one person, a form without an account, or a filter", () => {
    for (const page of ["/me", "/settings", "/sign-in", "/admin", "/admin/races", "/manage/some-club", "/r/some-runner", "/results/1b", "/runs/1b/here", "/report/x", "/league/join/abc", "/visitor", "/races?month=3", "/results?q=ali", "/clubs?utm_source=x&city=lahore"]) {
      expect(ready(page), page).toBe(false);
    }
    expect(ready("/races?utm_source=whatsapp&fbclid=1")).toBe(true);
  });
});

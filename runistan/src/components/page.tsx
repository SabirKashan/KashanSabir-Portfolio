import type { ReactNode } from "react";
import { site } from "@/config/site";
import { otherLocale } from "@/i18n/config";
import { getTranslate } from "@/i18n/server";
import { HomeIcon, MeIcon, RacesIcon, ResultsIcon, RunsIcon } from "./icons";
import { AppLink } from "./link";

const items = [
  { key: "home", href: "/", icon: HomeIcon },
  { key: "races", href: "/races", icon: RacesIcon },
  { key: "runs", href: "/runs", icon: RunsIcon },
  { key: "results", href: "/results", icon: ResultsIcon },
  { key: "me", href: "/me", icon: MeIcon },
] as const;

interface PageProps {
  /** The part of the menu that this page belongs to. */
  nav?: (typeof items)[number]["key"];
  /** The address of this page without the language, for the language switch. */
  path: string;
  /** Lists use two columns on a wide screen. A page about one thing stays narrow. */
  wide?: boolean;
  children: ReactNode;
}

export async function Page({ nav, path, wide = false, children }: PageProps) {
  const t = await getTranslate();
  const other = otherLocale(t.locale);
  const width = wide ? "max-w-4xl" : "max-w-xl";

  return (
    <>
      <a href="#main" className="skip button">
        {t("nav.skip")}
      </a>

      <header className="px-4">
        <div className="mx-auto flex min-h-14 max-w-4xl items-center justify-between gap-4">
          <AppLink href="/" className="flex min-h-12 items-center font-number text-[1.75rem] leading-none font-bold">
            {t.locale === "ur" ? site.nameUr : site.name}
          </AppLink>

          <nav
            aria-label={t("nav.label")}
            className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] md:static md:border-0 md:bg-transparent md:pb-0"
          >
            <ul className="mx-auto flex max-w-xl md:gap-2">
              {items.map(({ key, href, icon: Icon }) => (
                <li key={key} className="flex-1">
                  <AppLink
                    href={href}
                    aria-current={nav === key ? "page" : undefined}
                    className="flex min-h-14 flex-col items-center justify-center gap-0.5 border-t-3 border-transparent px-1 pb-1 text-sm leading-tight font-semibold text-soft aria-[current=page]:border-ink aria-[current=page]:text-ink md:flex-row md:gap-1.5 md:border-t-0 md:border-b-3 md:px-3 md:pt-1 md:text-base rtl:leading-relaxed"
                  >
                    <Icon />
                    {t(`nav.${key}`)}
                  </AppLink>
                </li>
              ))}
            </ul>
          </nav>

          <a
            href={`/lang/${other}?next=${encodeURIComponent(path)}`}
            lang={other}
            rel="nofollow"
            className="language flex min-h-12 min-w-12 items-center justify-end font-semibold"
          >
            {t("nav.otherLanguage")}
          </a>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="px-4 pt-2 pb-12">
        <div className={`mx-auto ${width}`}>{children}</div>
      </main>

      <footer className="border-t border-line px-4 pt-4 pb-28 md:pb-8">
        <ul className="mx-auto flex max-w-4xl flex-wrap gap-x-6">
          <li>
            <AppLink href="/clubs" className="link link-row">
              {t("nav.clubs")}
            </AppLink>
          </li>
          <li>
            <AppLink href={`/best-time/${site.defaultCity}`} className="link link-row">
              {t("nav.bestTime")}
            </AppLink>
          </li>
          {site.contactEmail && (
            <li>
              <a href={`mailto:${site.contactEmail}`} className="link link-row">
                {t("nav.contact")}
              </a>
            </li>
          )}
        </ul>
      </footer>
    </>
  );
}

export function PageTitle({ children, note }: { children: ReactNode; note?: ReactNode }) {
  return (
    <div className="mb-5">
      <h1 className="text-4xl">{children}</h1>
      {note && <p className="mt-1 text-soft">{note}</p>}
    </div>
  );
}

/** A part of a page with its own heading. */
export function Section({ title, action, children }: { title: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-9">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="text-2xl">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

import type { ReactNode } from "react";
import { site } from "@/config/site";
import { otherLocale } from "@/i18n/config";
import { getTranslate } from "@/i18n/server";
import { ClubsIcon, HomeIcon, Lanes, MeIcon, RacesIcon, Ridge, RunsIcon } from "./icons";
import { AppLink } from "./link";
import { Skyline } from "./skyline";

/** The same menu for everyone. A club leader is a runner too, and gets the club office on Clubs and Me. */
const items = [
  { key: "home", href: "/", icon: HomeIcon },
  { key: "races", href: "/races", icon: RacesIcon },
  { key: "runs", href: "/runs", icon: RunsIcon },
  { key: "clubs", href: "/clubs", icon: ClubsIcon },
  { key: "me", href: "/me", icon: MeIcon },
] as const;

/** Everything that does not fit in the menu. It stands at the foot of every page. */
const more = [
  { key: "results", href: "/results" },
  { key: "challenges", href: "/challenges" },
  { key: "league", href: "/league" },
  { key: "ramadan", href: `/ramadan/${site.defaultCity}` },
  { key: "bestTime", href: "/best-time" },
  { key: "about", href: "/about" },
  { key: "addClub", href: "/clubs/new" },
  { key: "addRace", href: "/races/new" },
  { key: "privacy", href: "/privacy" },
] as const;

interface PageProps {
  /** The part of the menu that this page belongs to. */
  nav?: (typeof items)[number]["key"];
  /** The address of this page without the language, for the language switch. */
  path: string;
  /** Lists use two columns on a wide screen. A page about one thing stays narrow. */
  wide?: boolean;
  /** Goes from one edge of the screen to the other, above the rest. */
  hero?: ReactNode;
  children: ReactNode;
}

export async function Page({ nav, path, wide = false, hero, children }: PageProps) {
  const t = await getTranslate();
  const other = otherLocale(t.locale);
  const width = wide ? "max-w-4xl" : "max-w-xl";

  return (
    <>
      <a href="#main" className="skip button">
        {t("nav.skip")}
      </a>

      <header className="bg-ink px-4 text-card">
        <div className="mx-auto flex min-h-14 max-w-4xl items-center justify-between gap-4">
          <AppLink href="/" className="flex min-h-12 items-center font-number text-[1.75rem] leading-none font-bold">
            {t.locale === "ur" ? site.nameUr : site.name}
          </AppLink>

          <nav
            aria-label={t("nav.label")}
            className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_18px_-12px_rgb(11_31_75/0.5)] md:static md:shadow-none md:border-0 md:bg-transparent md:pb-0"
          >
            <ul className="mx-auto flex max-w-xl md:gap-2">
              {items.map(({ key, href, icon: Icon }) => (
                <li key={key} className="flex-1">
                  <AppLink
                    href={href}
                    aria-current={nav === key ? "page" : undefined}
                    className="flex min-h-14 flex-col items-center justify-center gap-0.5 border-t-4 border-transparent px-1 pb-1 text-sm leading-tight font-semibold text-soft aria-[current=page]:border-main aria-[current=page]:text-ink md:flex-row md:gap-1.5 md:border-t-0 md:border-b-4 md:px-3 md:pt-1 md:text-base md:text-mist md:aria-[current=page]:text-card rtl:leading-relaxed"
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

      <main id="main" tabIndex={-1} className="pb-10">
        {hero}
        <div className="px-4">
          <div className={`mx-auto ${width}`}>{children}</div>
        </div>
      </main>

      <Ridge />
      <footer className="bg-ink px-4 pt-2 pb-28 text-card md:pb-8">
        <ul className="mx-auto grid max-w-4xl grid-cols-2 gap-x-6 md:flex md:flex-wrap">
          {more.map(({ key, href }) => (
            <li key={key}>
              <AppLink href={href} className="link link-row">
                {t(`nav.${key}`)}
              </AppLink>
            </li>
          ))}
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

/** A navy field with a link back, and the city when the page is about a place. The bib that comes after it lies half on the field. */
export function BackField({ city, children }: { city?: string; children: ReactNode }) {
  return (
    <div className="field-of-play field-tall">
      {city ? null : <Lanes />}
      {children}
      {city && <Skyline city={city} className="-mb-2 w-full" />}
    </div>
  );
}

/** The title of a page, on the navy field with the lanes of a track. */
export function PageTitle({ children, note, more }: { children: ReactNode; note?: ReactNode; more?: ReactNode }) {
  return (
    <div className="field-of-play">
      <Lanes />
      <h1 className="text-5xl">{children}</h1>
      {note && <p className="mt-2 max-w-prose text-mist">{note}</p>}
      {more}
    </div>
  );
}

/** A part of a page with its own heading. */
export function Section({ title, action, children }: { title: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-10">
      <div className="mb-4 flex flex-wrap items-center gap-x-4">
        <h2 className="heading-line text-3xl">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** What happens next, above a form. */
export function NumberedSteps({ steps }: { steps: string[] }) {
  return (
    <ol className="mb-8 space-y-3">
      {steps.map((step, i) => (
        <li key={step} className="flex items-center gap-4">
          <span aria-hidden className="grid size-11 flex-none place-items-center rounded-button bg-ink font-number text-2xl leading-none font-bold text-card">
            {i + 1}
          </span>
          <span>{step}</span>
        </li>
      ))}
    </ol>
  );
}

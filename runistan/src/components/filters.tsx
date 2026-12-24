import type { ReactNode } from "react";
import { localePath } from "@/i18n/config";
import { getTranslate } from "@/i18n/server";
import { AppLink } from "./link";

interface FiltersProps {
  /** The page that shows the filtered list. */
  path: string;
  /** The filters that are on, in words. */
  active: string[];
  /** Where the "clear" link goes. */
  clear: string;
  children: ReactNode;
}

/** Filters that work without scripts: a normal form that opens the same page with the choices in its address. */
export async function Filters({ path, active, clear, children }: FiltersProps) {
  const t = await getTranslate();
  return (
    <div className="mb-6">
      <details className="group rounded-card border border-line bg-card">
        <summary className="flex min-h-12 items-center justify-between gap-3 px-4 font-semibold">
          <span>
            {t("filters.title")}
            {active.length > 0 && <span className="font-normal">{`: ${active.join(t.locale === "ur" ? "، " : ", ")}`}</span>}
          </span>
          <svg aria-hidden width="14" height="9" fill="none" stroke="currentColor" strokeWidth="2.5" className="shrink-0 group-open:rotate-180">
            <path d="M1.5 1.5 7 7l5.5-5.5" />
          </svg>
        </summary>
        <form action={localePath(t.locale, path)} className="grid gap-4 border-t border-line p-4 sm:grid-cols-2">
          {children}
          <button className="button button-main sm:col-span-2">{t("filters.show")}</button>
        </form>
      </details>
      {active.length > 0 && (
        <AppLink href={clear} className="link link-row">
          {t("filters.clear")}
        </AppLink>
      )}
    </div>
  );
}

import { getTranslate } from "@/i18n/server";
import { AppLink } from "./link";

/** Links to the page before and after this one. Shows nothing when there is only one page. */
export async function Pagination({ page, hasNext, href }: { page: number; hasNext: boolean; href: (page: number) => string }) {
  const t = await getTranslate();
  if (page === 1 && !hasNext) return null;
  return (
    <nav aria-label={t("results.pages")} className="mt-4 flex justify-between gap-4">
      {page > 1 ? (
        <AppLink href={href(page - 1)} rel="prev" className="button">
          {t("results.previous")}
        </AppLink>
      ) : (
        <span />
      )}
      {hasNext && (
        <AppLink href={href(page + 1)} rel="next" className="button">
          {t("results.next")}
        </AppLink>
      )}
    </nav>
  );
}

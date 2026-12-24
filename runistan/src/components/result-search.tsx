import { localePath } from "@/i18n/config";
import { getTranslate } from "@/i18n/server";

interface ResultSearchProps {
  query?: string;
  /** The page that shows the answer. */
  path?: string;
  /** On Home the button is quiet, because Home has another main action. */
  main?: boolean;
}

/** The search box for "Find my results". */
export async function ResultSearch({ query, path = "/results", main = false }: ResultSearchProps) {
  const t = await getTranslate();
  return (
    <form action={localePath(t.locale, path)} role="search">
      <label htmlFor="result-query" className="mb-1.5 block font-semibold">
        {t("results.label")}
      </label>
      <div className="flex gap-2">
        <input
          id="result-query"
          type="search"
          name="q"
          defaultValue={query}
          required
          maxLength={80}
          autoComplete="name"
          enterKeyHint="search"
          dir="auto"
          className="field min-w-0 flex-1"
        />
        <button className={`button ${main ? "button-main" : ""}`}>{t("results.search")}</button>
      </div>
    </form>
  );
}

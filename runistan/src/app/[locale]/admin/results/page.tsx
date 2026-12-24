import { ActionForm } from "@/components/action-form";
import { AdminPage, adminMetadata } from "@/components/admin/admin-page";
import { ResultLine } from "@/components/admin/queue";
import { Submit } from "@/components/fields";
import { Section } from "@/components/page";
import { ResultSearch } from "@/components/result-search";
import { Empty } from "@/components/text";
import { getTranslate } from "@/i18n/server";
import { setHidden } from "@/lib/actions/admin";
import { requireAdmin } from "@/lib/auth";
import { findResults, listHiddenResults, type AdminResult } from "@/lib/data/admin";
import { one } from "@/lib/search-params";

export const generateMetadata = adminMetadata("admin.hideResult");

export default async function AdminResultsPage({ searchParams }: PageProps<"/[locale]/admin/results">) {
  await requireAdmin();
  const [t, params] = await Promise.all([getTranslate(), searchParams]);
  const query = (one(params.q) ?? "").trim().slice(0, 80);
  const [found, hidden] = await Promise.all([query ? findResults(query) : [], listHiddenResults()]);
  return (
    <AdminPage title={t("admin.hideResult")} path={query ? `/results?q=${encodeURIComponent(query)}` : "/results"}>
      <ResultSearch query={query} path="/admin/results" main />
      {query && (
        <div className="mt-6">
          {found.length > 0 ? <Results results={found} /> : <Empty>{t("results.noneFound", { query })}</Empty>}
        </div>
      )}
      {!query && hidden.length > 0 && (
        <Section title={t("admin.hidden")}>
          <Results results={hidden} />
        </Section>
      )}
    </AdminPage>
  );
}

async function Results({ results }: { results: AdminResult[] }) {
  const t = await getTranslate();
  return (
    <ul className="space-y-4">
      {results.map((result) => (
        <li key={result.id} className="rounded-card border border-line bg-card p-4">
          <ResultLine result={result} />
          <ActionForm action={setHidden.bind(null, t.locale, result.id, !result.hidden)} className="mt-3">
            <Submit look={result.hidden ? "plain" : "bad"}>{t(result.hidden ? "admin.show" : "admin.hide")}</Submit>
          </ActionForm>
        </li>
      ))}
    </ul>
  );
}

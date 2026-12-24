import { AdminPage, adminMetadata } from "@/components/admin/admin-page";
import { AskedBy, Decision, Queue, ResultLine } from "@/components/admin/queue";
import { getTranslate } from "@/i18n/server";
import { decideClaim } from "@/lib/actions/admin";
import { requireAdmin } from "@/lib/auth";
import { listClaims } from "@/lib/data/admin";

export const generateMetadata = adminMetadata("admin.resultClaims");

export default async function ClaimsPage() {
  await requireAdmin();
  const [t, { waiting, decided }] = await Promise.all([getTranslate(), listClaims()]);
  return (
    <AdminPage title={t("admin.resultClaims")} path="/claims">
      <p className="mb-4">{t("admin.claimNameNote")}</p>
      <Queue waiting={waiting} decided={decided}>
        {(claim) => (
          <>
            <ResultLine result={claim.result} />
            <AskedBy person={claim.person} />
            <Decision
              status={claim.status}
              approve={decideClaim.bind(null, t.locale, claim.id, "approved")}
              reject={decideClaim.bind(null, t.locale, claim.id, "rejected")}
            />
          </>
        )}
      </Queue>
    </AdminPage>
  );
}

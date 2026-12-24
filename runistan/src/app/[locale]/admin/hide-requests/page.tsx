import { ActionForm } from "@/components/action-form";
import { AdminPage, adminMetadata } from "@/components/admin/admin-page";
import { Queue, ResultLine } from "@/components/admin/queue";
import { Submit } from "@/components/fields";
import { Words } from "@/components/text";
import { getTranslate } from "@/i18n/server";
import { refuseToHide, setHidden } from "@/lib/actions/admin";
import { requireAdmin } from "@/lib/auth";
import { listHideRequests } from "@/lib/data/admin";

export const generateMetadata = adminMetadata("admin.hideRequests");

export default async function HideRequestsPage() {
  await requireAdmin();
  const [t, { waiting, decided }] = await Promise.all([getTranslate(), listHideRequests()]);
  return (
    <AdminPage title={t("admin.hideRequests")} path="/hide-requests">
      <Queue waiting={waiting} decided={decided}>
        {({ id, status, result, reason, contact_email }) => (
          <>
            <ResultLine result={result} />
            <Words className="mt-2">{reason ?? t("admin.noReason")}</Words>
            {contact_email && (
              <a href={`mailto:${contact_email}`} className="link link-row [overflow-wrap:anywhere]">
                <bdi>{contact_email}</bdi>
              </a>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-3">
              {!result.hidden && (
                <ActionForm action={setHidden.bind(null, t.locale, result.id, true)}>
                  <Submit look="bad">{t("admin.hide")}</Submit>
                </ActionForm>
              )}
              {status === "pending" && (
                <ActionForm action={refuseToHide.bind(null, t.locale, id)}>
                  <Submit>{t("admin.keep")}</Submit>
                </ActionForm>
              )}
              {status !== "pending" && result.hidden && (
                <ActionForm action={setHidden.bind(null, t.locale, result.id, false)}>
                  <Submit>{t("admin.show")}</Submit>
                </ActionForm>
              )}
            </div>
          </>
        )}
      </Queue>
    </AdminPage>
  );
}

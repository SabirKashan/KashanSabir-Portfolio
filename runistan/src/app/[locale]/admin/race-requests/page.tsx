import { ActionForm } from "@/components/action-form";
import { AdminPage, adminMetadata } from "@/components/admin/admin-page";
import { AskedBy, Queue } from "@/components/admin/queue";
import { Submit } from "@/components/fields";
import { AppLink, OutLink } from "@/components/link";
import { Name, Words } from "@/components/text";
import { getTranslate } from "@/i18n/server";
import { rejectSuggestion } from "@/lib/actions/admin";
import { requireAdmin } from "@/lib/auth";
import { placeName } from "@/lib/data/places";
import { listSuggestions } from "@/lib/data/race-suggestions";
import { formatDay } from "@/lib/format";

export const generateMetadata = adminMetadata("admin.raceRequests");

export default async function RaceRequestsPage() {
  await requireAdmin();
  const [t, { waiting, decided }] = await Promise.all([getTranslate(), listSuggestions()]);
  return (
    <AdminPage title={t("admin.raceRequests")} path="/race-requests">
      <p className="mb-5">{t("admin.raceRequestsNote")}</p>
      <Queue waiting={waiting} decided={decided}>
        {(race) => (
          <>
            <p className="text-lg font-semibold">
              <Name>{race.name}</Name>
            </p>
            <ul className="dots">
              <li>{placeName(t.locale, race.city, race.village)}</li>
              <li>{race.race_date ? formatDay(t, race.race_date, "plain") : t("addRace.noDate")}</li>
            </ul>
            <AskedBy person={race.person} />
            {race.about && <Words className="mt-2">{race.about}</Words>}
            {race.link && (
              <p className="[overflow-wrap:anywhere]">
                <OutLink href={race.link} className="link link-row">
                  <bdi lang="en">{race.link}</bdi>
                </OutLink>
              </p>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-3">
              {race.status !== "pending" && <span className="tag">{t(race.status === "approved" ? "admin.approved" : "admin.rejected")}</span>}
              {race.status !== "approved" && (
                <AppLink href={`/admin/races/new?from=${race.id}`} className="button">
                  {t("admin.makeRace")}
                </AppLink>
              )}
              {race.status === "pending" && (
                <ActionForm action={rejectSuggestion.bind(null, t.locale, race.id)}>
                  <Submit look="bad">{t("admin.reject")}</Submit>
                </ActionForm>
              )}
            </div>
          </>
        )}
      </Queue>
    </AdminPage>
  );
}

import { AdminPage, adminMetadata } from "@/components/admin/admin-page";
import { AskedBy, Decision, Queue } from "@/components/admin/queue";
import { AppLink, OutLink } from "@/components/link";
import { Name, Words } from "@/components/text";
import { getTranslate } from "@/i18n/server";
import { decideClub } from "@/lib/actions/admin";
import { requireAdmin } from "@/lib/auth";
import { listClubRequests } from "@/lib/data/admin";
import { placeName } from "@/lib/data/places";

export const generateMetadata = adminMetadata("admin.clubRequests");

export default async function ClubRequestsPage() {
  await requireAdmin();
  const [t, { waiting, decided }] = await Promise.all([getTranslate(), listClubRequests()]);
  return (
    <AdminPage title={t("admin.clubRequests")} path="/club-requests">
      <p className="mb-5">{t("admin.clubRequestsNote")}</p>
      <Queue waiting={waiting} decided={decided}>
        {(club) => (
          <>
            <p className="text-lg">
              <AppLink href={`/clubs/${club.slug}`} className="link">
                <Name>{club.name}</Name>
              </AppLink>
            </p>
            <p>{placeName(t.locale, club.city, club.village)}</p>
            {club.leaders.map(({ person }) => (
              <AskedBy key={person.handle} person={person} />
            ))}
            {club.about && <Words className="mt-2">{club.about}</Words>}
            <ul>
              {[club.website, club.instagram, club.strava_club].filter((href) => href !== null).map((href) => (
                <li key={href} className="[overflow-wrap:anywhere]">
                  <OutLink href={href} className="link link-row">
                    <bdi lang="en">{href}</bdi>
                  </OutLink>
                </li>
              ))}
            </ul>
            <Decision
              status={club.status}
              approve={decideClub.bind(null, t.locale, club.id, "approved")}
              reject={decideClub.bind(null, t.locale, club.id, "rejected")}
            />
          </>
        )}
      </Queue>
    </AdminPage>
  );
}

import { AdminPage, adminMetadata } from "@/components/admin/admin-page";
import { AskedBy, Decision, Queue } from "@/components/admin/queue";
import { AppLink } from "@/components/link";
import { Name, Words } from "@/components/text";
import { getTranslate } from "@/i18n/server";
import { decideClubClaim } from "@/lib/actions/admin";
import { requireAdmin } from "@/lib/auth";
import { listClubClaims } from "@/lib/data/admin";

export const generateMetadata = adminMetadata("admin.clubClaims");

export default async function ClubClaimsPage() {
  await requireAdmin();
  const [t, { waiting, decided }] = await Promise.all([getTranslate(), listClubClaims()]);
  return (
    <AdminPage title={t("admin.clubClaims")} path="/club-claims">
      <Queue waiting={waiting} decided={decided}>
        {(claim) => (
          <>
            <p className="text-lg">
              <AppLink href={`/clubs/${claim.club.slug}`} className="link">
                <Name>{claim.club.name}</Name>
              </AppLink>
            </p>
            <AskedBy person={claim.person} />
            <Words className="mt-2">{claim.message}</Words>
            <Decision
              status={claim.status}
              approve={decideClubClaim.bind(null, t.locale, claim.id, "approved")}
              reject={decideClubClaim.bind(null, t.locale, claim.id, "rejected")}
            />
          </>
        )}
      </Queue>
    </AdminPage>
  );
}

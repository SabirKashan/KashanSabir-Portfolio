import { AdminPage, adminMetadata } from "@/components/admin/admin-page";
import { Decision, Queue } from "@/components/admin/queue";
import { Name } from "@/components/text";
import { getTranslate } from "@/i18n/server";
import { decideTeam } from "@/lib/actions/league";
import { requireAdmin } from "@/lib/auth";
import { listTeamsToDecide } from "@/lib/data/league";

export const generateMetadata = adminMetadata("admin.teams");

export default async function TeamsPage() {
  await requireAdmin();
  const [t, { waiting, decided }] = await Promise.all([getTranslate(), listTeamsToDecide()]);
  return (
    <AdminPage title={t("admin.teams")} path="/teams">
      <Queue waiting={waiting} decided={decided}>
        {(team) => (
          <>
            <p className="text-lg font-semibold">
              <Name>{team.company}</Name>
            </p>
            <p>
              <Name>{team.name}</Name>
            </p>
            <p className="text-soft">
              <Name>{team.season.name}</Name>
            </p>
            <Decision
              status={team.status}
              approve={decideTeam.bind(null, t.locale, team.id, "approved")}
              reject={decideTeam.bind(null, t.locale, team.id, "rejected")}
            />
          </>
        )}
      </Queue>
    </AdminPage>
  );
}

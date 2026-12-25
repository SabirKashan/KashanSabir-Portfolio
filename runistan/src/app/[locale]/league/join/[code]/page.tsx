import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { adminMetadata } from "@/components/admin/admin-page";
import { Submit } from "@/components/fields";
import { AppLink } from "@/components/link";
import { Page, PageTitle } from "@/components/page";
import { Name } from "@/components/text";
import { getTranslate } from "@/i18n/server";
import { joinTeam } from "@/lib/actions/league";
import { getUser } from "@/lib/auth";
import { getTeamInvite, teamSize } from "@/lib/data/league";

export const generateMetadata = adminMetadata("league.joinTitle");

export default async function JoinTeamPage({ params }: PageProps<"/[locale]/league/join/[code]">) {
  const { code } = await params;
  const [t, team, user] = await Promise.all([getTranslate(), getTeamInvite(code), getUser()]);
  if (!team) notFound();
  const path = `/league/join/${code}`;
  return (
    <Page path={path}>
      <PageTitle note={<Name>{team.season_name}</Name>}>{t("league.joinTitle")}</PageTitle>
      <div className="bib">
        <p className="bib-band">
          <Name>{team.company}</Name>
        </p>
        <h2 className="text-3xl">
          <Name>{team.name}</Name>
        </h2>
        <p className="text-soft">{t("league.people", { people: team.people, size: teamSize })}</p>
        <div className="bib-strip">
          {user ? (
            <ActionForm action={joinTeam.bind(null, t.locale, code)}>
              <Submit look="main" className="w-full">
                {t("league.join")}
              </Submit>
            </ActionForm>
          ) : (
            <AppLink href={`/sign-in?next=${encodeURIComponent(path)}`} className="button button-main w-full">
              {t("league.join")}
            </AppLink>
          )}
          <p className="mt-3 text-sm text-soft">{t("league.joinNote")}</p>
        </div>
      </div>
    </Page>
  );
}

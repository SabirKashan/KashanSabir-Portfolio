import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { TeamArt } from "@/components/art";
import { Submit, TextField } from "@/components/fields";
import { AppLink } from "@/components/link";
import { Page, PageTitle, Section } from "@/components/page";
import { WhatsAppButton } from "@/components/share";
import { Steps } from "@/components/steps";
import { Empty, Name, Notice } from "@/components/text";
import { getTranslate } from "@/i18n/server";
import { createTeam, leaveTeam } from "@/lib/actions/league";
import { getUser } from "@/lib/auth";
import { listLeague, listMyTeam, listSeasons, teamSize } from "@/lib/data/league";
import { formatRaceDate } from "@/lib/format";
import { pageMetadata } from "@/lib/metadata";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslate();
  return pageMetadata(t, { path: "/league", title: t("nav.league"), description: t("league.description"), image: "league" });
}

export default async function LeaguePage() {
  const [t, seasons, user] = await Promise.all([getTranslate(), listSeasons(), getUser()]);
  const season = seasons.find(({ open }) => open) ?? seasons[0];
  return (
    <Page path="/league">
      <PageTitle note={t("league.description")}>{t("nav.league")}</PageTitle>
      {season ? <Season season={season} signedIn={user !== null} /> : <Empty>{t("league.none")}</Empty>}
      <Steps
        art={<TeamArt className="mx-auto h-44" />}
        title={t("league.howTitle")}
        steps={[t("league.rules.team"), t("league.rules.points"), t("league.rules.official")]}
      />
    </Page>
  );
}

async function Season({ season, signedIn }: { season: Awaited<ReturnType<typeof listSeasons>>[number]; signedIn: boolean }) {
  const [t, table] = await Promise.all([getTranslate(), listLeague(season.id)]);
  const races = season.races.map(({ race }) => race).sort((a, b) => a.race_date.localeCompare(b.race_date));
  return (
    <>
      <h2 className="text-3xl">
        <Name>{season.name}</Name>
      </h2>
      {season.open ? <MyTeam season={season} signedIn={signedIn} /> : <p className="mt-2">{t("form.error.seasonClosed")}</p>}

      <Section title={t("league.table")}>
        {table.length === 0 ? (
          <Empty>{t("league.noTeams")}</Empty>
        ) : (
          <ol className="panel divide-y divide-line">
            {table.map((team, i) => (
              <li key={i} className="flex min-h-16 items-center gap-3 px-4 py-2">
                <span className="w-9 flex-none font-number text-3xl leading-none font-bold">{team.place}</span>
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  <span className="block font-semibold">
                    <Name>{team.company}</Name>
                  </span>
                  <span className="block text-soft">
                    <Name>{team.name}</Name>
                  </span>
                </span>
                <span className="flex-none text-end">
                  <span className="block font-number text-3xl leading-none font-bold">{team.points}</span>
                  <span className="text-sm text-soft">{t("league.finishes", { count: team.finishes })}</span>
                </span>
              </li>
            ))}
          </ol>
        )}
      </Section>

      <Section title={t("league.races")}>
        {races.length === 0 ? (
          <Empty>{t("league.noRaces")}</Empty>
        ) : (
          <ul className="panel divide-y divide-line">
            {races.map((race) => (
              <li key={race.id}>
                <AppLink href={`/races/${race.slug}`} className="block px-4 py-3 hover:bg-page">
                  <span className="link">
                    <Name>{race.name}</Name>
                  </span>
                  <span className="block text-soft">{formatRaceDate(t, race, "plain")}</span>
                </AppLink>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}

async function MyTeam({ season, signedIn }: { season: { id: string }; signedIn: boolean }) {
  const t = await getTranslate();
  if (!signedIn) {
    return (
      <AppLink href="/sign-in?next=%2Fleague" className="button button-main mt-4 w-full">
        {t("league.create")}
      </AppLink>
    );
  }
  const people = await listMyTeam(season.id);
  if (people.length === 0) {
    return (
      <Section title={t("league.create")}>
        <ActionForm action={createTeam.bind(null, t.locale, season.id)} className="space-y-4">
          <TextField name="company" label={t("league.company")} maxLength={60} dir="auto" />
          <TextField name="team" label={t("league.teamName")} maxLength={60} dir="auto" />
          <p className="text-soft">{t("league.createNote")}</p>
          <Submit look="main" className="w-full">
            {t("league.create")}
          </Submit>
        </ActionForm>
      </Section>
    );
  }
  const team = people[0];
  return (
    <Section title={t("league.mine")}>
      <div className="bib">
        <p className="bib-band">
          <Name>{team.company}</Name>
        </p>
        <h3 className="text-3xl">
          <Name>{team.name}</Name>
        </h3>
        <ol className="mt-3 divide-y divide-line border-y border-line">
          {people.map((person, i) => (
            <li key={i} className="flex min-h-12 items-center gap-2">
              <span>
                <Name>{person.member_name ?? t("run.someone")}</Name>
              </span>
              {person.is_me && <span className="tag">{t("run.you")}</span>}
            </li>
          ))}
        </ol>
        {people.length < teamSize && (
          <div className="mt-4">
            <p className="mb-3">{t("league.missing", { count: teamSize - people.length })}</p>
            <WhatsAppButton path={`/league/join/${team.code}`} text={t("league.inviteText", { team: team.name, company: team.company })} />
          </div>
        )}
      </div>
      {team.status !== "approved" && (
        <div className="mt-4">
          <Notice>{t(team.status === "pending" ? "league.pending" : "league.rejected")}</Notice>
        </div>
      )}
      <ActionForm action={leaveTeam.bind(null, t.locale, season.id)} className="mt-4">
        <Submit>{t("league.leave")}</Submit>
      </ActionForm>
    </Section>
  );
}

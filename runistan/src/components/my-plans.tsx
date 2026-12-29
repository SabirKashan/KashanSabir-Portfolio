import type { ReactNode } from "react";
import { getTranslate } from "@/i18n/server";
import { getUser } from "@/lib/auth";
import { listMyChallenges, phaseOf } from "@/lib/data/challenges";
import { listMyMemberships } from "@/lib/data/club-claims";
import { listMyRuns } from "@/lib/data/runs";
import { formatDayFromNow, formatTime } from "@/lib/format";
import { dayOf, daysBetween } from "@/lib/time";
import { AppLink } from "./link";
import { Section } from "./page";
import { answerKey } from "./run-card";
import { Empty, Name } from "./text";

/** For the runner on their own page: the runs they said yes to, their clubs and their challenges. Nobody else sees this. */
export async function MyPlans({ leads }: { /** The clubs that have their own box already. */ leads: string[] }) {
  const [t, user] = await Promise.all([getTranslate(), getUser()]);
  if (!user) return null;
  const [runs, memberships, challenges] = await Promise.all([listMyRuns(), listMyMemberships(user.id), listMyChallenges(user.id)]);
  const clubs = memberships.filter(({ club }) => !leads.includes(club.id));
  const today = dayOf(new Date());

  return (
    <>
      <Section title={t("profile.myRuns")}>
        {runs.length > 0 ? (
          <Rows>
            {runs.map((run) => {
              const start = new Date(run.starts_at);
              const cancelled = run.status === "cancelled";
              return (
                <Row key={run.id} href={`/runs/${run.id}`} title={run.title}>
                  <span className={cancelled ? "text-soft line-through" : undefined}>
                    {formatDayFromNow(t, dayOf(start), today)}
                    {t.locale === "ur" ? "، " : ", "}
                    {formatTime(t, start, run.time_is_approximate)}
                  </span>
                  <span className={`block ${cancelled ? "font-semibold text-bad" : "text-soft"}`}>
                    {cancelled ? t("runs.cancelled") : t(answerKey(run, run.my_status!))}
                  </span>
                  {run.edited && !cancelled && <span className="block font-semibold">{t("runs.changed")}</span>}
                </Row>
              );
            })}
          </Rows>
        ) : (
          <Empty
            action={
              <AppLink href="/runs" className="button">
                {t("home.allRuns")}
              </AppLink>
            }
          >
            {t("profile.noRuns")}
          </Empty>
        )}
      </Section>

      {clubs.length > 0 && (
        <Section title={t("profile.myClubs")}>
          <Rows>
            {clubs.map(({ club, status }) => (
              <Row key={club.id} href={`/clubs/${club.slug}`} title={club.name}>
                <span className="text-soft">{t(status === "member" ? "profile.member" : "run.youAreWaiting")}</span>
              </Row>
            ))}
          </Rows>
        </Section>
      )}
      {clubs.length === 0 && leads.length === 0 && (
        <Section title={t("clubs.title")}>
          <p className="mb-3">{t("clubs.joinIn")}</p>
          <div className="flex flex-wrap gap-2">
            <AppLink href="/clubs" className="button">
              {t("clubs.find")}
            </AppLink>
            <AppLink href="/clubs/new" className="button">
              {t("nav.addClub")}
            </AppLink>
          </div>
        </Section>
      )}

      {challenges.length > 0 && (
        <Section title={t("profile.myChallenges")}>
          <Rows>
            {challenges.map((challenge) => {
              const phase = phaseOf(challenge, today);
              return (
                <Row key={challenge.id} href={`/challenges/${challenge.slug}`} title={challenge.name}>
                  <span className="text-soft">
                    {phase === "over"
                      ? t("challenge.over")
                      : t(`challenge.${phase}`, { count: phase === "coming" ? daysBetween(today, challenge.starts_on) : daysBetween(today, challenge.ends_on) + 1 })}
                  </span>
                </Row>
              );
            })}
          </Rows>
        </Section>
      )}
    </>
  );
}

const Rows = ({ children }: { children: ReactNode }) => <ul className="panel divide-y divide-line">{children}</ul>;

function Row({ href, title, children }: { href: string; title: string; children: ReactNode }) {
  return (
    <li>
      <AppLink href={href} className="block px-4 py-3 hover:bg-page">
        <span className="link">
          <Name>{title}</Name>
        </span>
        <span className="block">{children}</span>
      </AppLink>
    </li>
  );
}

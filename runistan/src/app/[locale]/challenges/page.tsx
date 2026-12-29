import type { Metadata } from "next";
import { MedalArt } from "@/components/art";
import { ChallengeBib } from "@/components/challenge-card";
import { Page, PageTitle, Section } from "@/components/page";
import { Steps } from "@/components/steps";
import { Empty } from "@/components/text";
import { getTranslate } from "@/i18n/server";
import { listChallenges, phaseOf } from "@/lib/data/challenges";
import { pageMetadata } from "@/lib/metadata";
import { dayOf } from "@/lib/time";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslate();
  return pageMetadata(t, { path: "/challenges", title: t("nav.challenges"), description: t("challenge.description"), image: "challenges" });
}

export default async function ChallengesPage() {
  const today = dayOf(new Date());
  const [t, challenges] = await Promise.all([getTranslate(), listChallenges()]);
  const groups = (["on", "coming", "over"] as const)
    .map((phase) => ({ phase, list: challenges.filter((challenge) => phaseOf(challenge, today) === phase) }))
    .filter(({ list }) => list.length > 0);
  return (
    <Page path="/challenges" wide>
      <PageTitle note={t("challenge.description")}>{t("nav.challenges")}</PageTitle>
      {groups.length === 0 && (
        <>
          <Empty>{t("challenge.none")}</Empty>
          <Steps
            art={<MedalArt className="mx-auto h-52" />}
            title={t("challenge.stepsTitle")}
            steps={[t("challenge.steps.join"), t("challenge.steps.run"), t("challenge.steps.medal")]}
          />
        </>
      )}
      {groups.map(({ phase, list }) => (
        <Section key={phase} title={t(`challenge.title.${phase}`)}>
          <ul className="grid gap-4 md:grid-cols-2">
            {list.map((challenge) => (
              <li key={challenge.id}>
                <ChallengeBib challenge={challenge} today={today} heading="h2" />
              </li>
            ))}
          </ul>
        </Section>
      ))}
    </Page>
  );
}

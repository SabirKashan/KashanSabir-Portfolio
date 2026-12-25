import type { ReactNode } from "react";
import { getTranslate } from "@/i18n/server";
import { formatNumber, type Translate } from "@/i18n/translate";
import { textOn } from "@/lib/colour";
import { phaseOf, type Challenge } from "@/lib/data/challenges";
import { formatDay } from "@/lib/format";
import { daysBetween, type Day } from "@/lib/time";
import { AppLink } from "./link";
import { Big, Name } from "./text";

export function goalText(t: Translate, { goal_type, goal_value }: Pick<Challenge, "goal_type" | "goal_value">): string {
  return t(`challenge.goal.${goal_type}`, { value: goal_value });
}

/** The band in the colour of the brand, and the goal as the largest thing on the bib. */
export async function ChallengeBib({ challenge, today, heading, children }: { challenge: Challenge; today: Day; heading: "h1" | "h2"; children?: ReactNode }) {
  const t = await getTranslate();
  const phase = phaseOf(challenge, today);
  const Title = heading;
  const count = phase === "coming" ? daysBetween(today, challenge.starts_on) : daysBetween(today, challenge.ends_on) + 1;
  return (
    <article className="bib h-full">
      <p className="bib-band justify-between" style={{ backgroundColor: challenge.colour, color: textOn(challenge.colour) }}>
        <span>
          <Name>{challenge.brand}</Name>
        </span>
        <span>{phase === "over" ? t("challenge.over") : t(`challenge.${phase}`, { count })}</span>
      </p>
      <div className="flex items-end justify-between gap-3">
        <p className="bib-number [&_.bib-unit]:text-2xl">
          <Big text={goalText(t, challenge)} number={formatNumber(challenge.goal_value)} />
        </p>
        {/* eslint-disable-next-line @next/next/no-img-element -- a small picture from the database */}
        <img src={`/logo/${challenge.slug}`} alt="" width={64} height={64} className="size-16 object-contain" />
      </div>
      <Title className="mt-3 text-3xl">
        {heading === "h2" ? (
          <AppLink href={`/challenges/${challenge.slug}`} className="bib-link">
            <Name>{challenge.name}</Name>
          </AppLink>
        ) : (
          <Name>{challenge.name}</Name>
        )}
      </Title>
      <p className="text-soft">
        {t("challenge.dates", { from: formatDay(t, challenge.starts_on, "short"), to: formatDay(t, challenge.ends_on, "plain") })}
      </p>
      {children && <div className="bib-strip">{children}</div>}
    </article>
  );
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { ChallengeBib, goalText } from "@/components/challenge-card";
import { CheckField, PhotoField, ScreenshotField, Submit, TextField } from "@/components/fields";
import { AppLink } from "@/components/link";
import { BackField, Page, Section } from "@/components/page";
import { WhatsAppButton } from "@/components/share";
import { ShareCardPicture } from "@/components/share-card-picture";
import { Empty, Fact, Facts, Name, Notice, Words } from "@/components/text";
import { getTranslate } from "@/i18n/server";
import { joinChallenge, leaveChallenge, logRun, readRun, takeRunBack } from "@/lib/actions/challenges";
import { getUser } from "@/lib/auth";
import {
  countJoined,
  getChallenge,
  getDraw,
  getMyScore,
  listLeaderboard,
  listMyRuns,
  phaseOf,
  type Challenge,
} from "@/lib/data/challenges";
import { cityName, listCities } from "@/lib/data/places";
import { drawWinners, isSameSeed } from "@/lib/draw";
import { formatDay, formatKm } from "@/lib/format";
import { pageMetadata } from "@/lib/metadata";
import { canRead } from "@/lib/pictures/reader";
import { formatDuration } from "@/lib/results/duration";
import { addDays, dayOf } from "@/lib/time";

export async function generateMetadata({ params }: PageProps<"/[locale]/challenges/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const [t, challenge] = await Promise.all([getTranslate(), getChallenge(slug)]);
  if (!challenge) notFound();
  return pageMetadata(t, {
    path: `/challenges/${slug}`,
    title: challenge.name,
    description: t("challenge.shareText", { name: challenge.name, goal: goalText(t, challenge) }),
    image: challenge.published ? `challenge/${slug}` : "challenges",
    index: challenge.published,
  });
}

export default async function ChallengePage({ params }: PageProps<"/[locale]/challenges/[slug]">) {
  const { slug } = await params;
  const today = dayOf(new Date());
  const [t, challenge, user, cities] = await Promise.all([getTranslate(), getChallenge(slug), getUser(), listCities()]);
  if (!challenge) notFound();
  const [joined, score] = await Promise.all([countJoined(challenge.id), user ? getMyScore(challenge.id) : null]);

  const path = `/challenges/${slug}`;
  const phase = phaseOf(challenge, today);
  const city = cities.find(({ id }) => id === challenge.city_id);
  // Three extra days for a run on the last evening.
  const canLog = score && phase !== "coming" && today <= addDays(challenge.ends_on, 3) && !challenge.drawn_at;

  return (
    <Page path={path}>
      <BackField>
        <AppLink href="/challenges" className="link link-row">
          {t("challenge.backToAll")}
        </AppLink>
      </BackField>
      <ChallengeBib challenge={challenge} today={today} heading="h1">
        {score ? (
          <MyScore challenge={challenge} score={Number(score.score)} reached={score.reached} ticket={score.ticket} />
        ) : phase === "over" ? (
          <p>{t("challenge.closed")}</p>
        ) : user ? (
          <ActionForm action={joinChallenge.bind(null, t.locale, challenge.id)}>
            <Submit look="main" className="w-full">
              {t("challenge.join")}
            </Submit>
          </ActionForm>
        ) : (
          <AppLink href={`/sign-in?next=${encodeURIComponent(path)}`} className="button button-main w-full">
            {t("challenge.join")}
          </AppLink>
        )}
        <p className="mt-3 text-soft">{t("challenge.people", { count: joined })}</p>
      </ChallengeBib>

      {!challenge.published && (
        <div className="mt-5">
          <Notice>{t("admin.challenge.draft")}</Notice>
        </div>
      )}

      {score?.reached && (
        <Section title={t("challenge.medal")}>
          <ShareCardPicture
            src={`/medal/${slug}?lang=${t.locale}`}
            fileName={`${slug}-medal.png`}
            alt={t("challenge.medalAlt", { name: challenge.name })}
            shareText={t("challenge.medalShare")}
            saveText={t("result.cardDownload")}
            main={!canLog}
          />
        </Section>
      )}

      {canLog && (
        <Section title={t("challenge.logTitle")}>
          <ActionForm action={logRun.bind(null, t.locale, challenge.id)} className="space-y-5">
            {canRead() ? (
              <ScreenshotField
                name="screenshot"
                label={t("challenge.screenshot")}
                hint={`${t("challenge.screenshotHint")} ${t("challenge.readBy")}`}
                reader={readRun.bind(null, challenge.id)}
                texts={{
                  reading: t("challenge.reading"),
                  readDone: t("challenge.readDone"),
                  readPart: t("challenge.readPart"),
                  readNone: t("challenge.readNone"),
                }}
              />
            ) : (
              <PhotoField name="screenshot" label={t("challenge.screenshot")} hint={t("challenge.screenshotHint")} />
            )}
            <TextField type="date" name="day" label={t("run.newDate")} defaultValue={today} max={today} />
            <div className="grid grid-cols-2 gap-3">
              <TextField name="km" label={t("challenge.km")} inputMode="decimal" dir="ltr" maxLength={6} />
              <TextField name="time" label={t("challenge.time")} dir="ltr" maxLength={8} />
            </div>
            <p className="text-soft">{t(canRead() ? "challenge.checkNoteRead" : "challenge.checkNote")}</p>
            <Submit look="main" className="w-full">
              {t("challenge.send")}
            </Submit>
          </ActionForm>
        </Section>
      )}

      {score && user && <MyRuns challenge={challenge} userId={user.id} />}
      <Leaderboard challenge={challenge} />

      <Section title={t("challenge.rules")}>
        <Facts>
          <Fact term={t("challenge.goalLabel")}>{goalText(t, challenge)}</Fact>
          <Fact term={t("races.city")}>{city ? cityName(t.locale, city) : t("challenge.everywhere")}</Fact>
          <Fact term={t("challenge.counts")}>{t(`challenge.how.${challenge.goal_type}`)}</Fact>
        </Facts>
        {challenge.rules && <Words className="mt-3">{challenge.rules}</Words>}
        <p className="mt-3 text-soft">{t("challenge.privacy")}</p>
      </Section>

      {(challenge.prizes || challenge.prize_count > 0) && (
        <Section title={t("challenge.prizes")}>
          {challenge.prizes && <Words>{challenge.prizes}</Words>}
          {challenge.prize_count > 0 && <Draw challenge={challenge} myTicket={score?.ticket} />}
        </Section>
      )}

      {challenge.published && (
        <div className="mt-8">
          <WhatsAppButton path={path} text={t("challenge.shareText", { name: challenge.name, goal: goalText(t, challenge) })} />
        </div>
      )}
      {score && phase !== "over" && (
        <details className="mt-6">
          <summary className="link link-row">{t("challenge.leave")}</summary>
          <ActionForm action={leaveChallenge.bind(null, t.locale, challenge.id)} className="space-y-3">
            <CheckField name="sure" label={t("challenge.leaveSure")} required />
            <Submit look="bad">{t("challenge.leave")}</Submit>
          </ActionForm>
        </details>
      )}
    </Page>
  );
}

const amount = (t: Awaited<ReturnType<typeof getTranslate>>, { goal_type }: Pick<Challenge, "goal_type">, value: number) =>
  goal_type === "active_days" ? t("challenge.days", { count: value }) : formatKm(t, value);

async function MyScore({ challenge, score, reached, ticket }: { challenge: Challenge; score: number; reached: boolean; ticket: string }) {
  const t = await getTranslate();
  const part = Math.min(100, (score / challenge.goal_value) * 100);
  return (
    <div>
      <p className="text-lg font-semibold">
        {reached ? t("challenge.reached") : t("challenge.mine", { done: amount(t, challenge, score), goal: amount(t, challenge, challenge.goal_value) })}
      </p>
      <div aria-hidden className="mt-2 h-4 overflow-hidden rounded-button border-2 border-ink bg-page">
        <div className="h-full bg-ink" style={{ width: `${part}%` }} />
      </div>
      {challenge.prize_count > 0 && <p className="mt-2 text-soft">{t("challenge.ticket", { ticket })}</p>}
    </div>
  );
}

async function MyRuns({ challenge, userId }: { challenge: Challenge; userId: string }) {
  const [t, runs] = await Promise.all([getTranslate(), listMyRuns(challenge.id, userId)]);
  if (runs.length === 0) return null;
  return (
    <Section title={t("challenge.myRuns")}>
      <ul className="panel divide-y divide-line">
        {runs.map((run) => (
          <li key={run.id} className="px-4 py-3">
            <p className="flex flex-wrap justify-between gap-x-4 font-semibold">
              <span>{formatDay(t, run.run_day, "short")}</span>
              <span>{t("challenge.runLine", { km: formatKm(t, Number(run.km)), time: formatDuration(run.seconds) })}</span>
            </p>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
              <span className="tag">{t(`challenge.status.${run.status as "pending" | "approved" | "rejected"}`)}</span>
              {run.status === "pending" && (
                <ActionForm action={takeRunBack.bind(null, t.locale, run.id)}>
                  <Submit>{t("challenge.takeBack")}</Submit>
                </ActionForm>
              )}
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}

async function Leaderboard({ challenge }: { challenge: Challenge }) {
  const [t, board] = await Promise.all([getTranslate(), listLeaderboard(challenge.id)]);
  return (
    <Section title={t("challenge.board")}>
      {board.length === 0 ? (
        <Empty>{t("challenge.boardEmpty")}</Empty>
      ) : (
        <ol className="panel divide-y divide-line">
          {board.map((row, i) => {
            const name = <Name>{row.display_name ?? t("run.someone")}</Name>;
            return (
              <li key={i} className={`flex min-h-14 items-center gap-3 px-4 ${row.is_me ? "bg-page" : ""}`}>
                <span className="w-9 flex-none font-number text-3xl leading-none font-bold">{row.place}</span>
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  {row.handle ? (
                    <AppLink href={`/r/${row.handle}`} className="link link-row">
                      {name}
                    </AppLink>
                  ) : (
                    name
                  )}{" "}
                  {row.is_me && <span className="tag">{t("run.you")}</span>}
                </span>
                <span className="flex-none text-end font-semibold">
                  {amount(t, challenge, Number(row.score))}
                  {row.reached && <span className="block text-sm text-good">{t("challenge.done")}</span>}
                </span>
              </li>
            );
          })}
        </ol>
      )}
      <p className="mt-2 text-sm text-soft">{t("challenge.boardNote")}</p>
    </Section>
  );
}

/** The seed, the tickets and the winners. This page works the draw out again each time someone opens it. */
async function Draw({ challenge, myTicket }: { challenge: Challenge; myTicket?: string }) {
  const t = await getTranslate();
  const { seed, seed_hash: hash } = challenge;
  const code = (text: string) => (
    <code dir="ltr" lang="en" className="block text-sm [overflow-wrap:anywhere]">
      {text}
    </code>
  );
  if (!seed || !hash) {
    return (
      <div className="mt-3">
        <p>{t("challenge.drawSoon", { count: challenge.prize_count })}</p>
        {hash && (
          <details className="mt-2">
            <summary className="link link-row">{t("challenge.drawHow")}</summary>
            <p className="mb-2">{t("challenge.drawBefore")}</p>
            {code(hash)}
          </details>
        )}
      </div>
    );
  }
  const { winners, tickets } = await getDraw(challenge.id);
  const again = drawWinners(seed, tickets, winners.length);
  const isFair = isSameSeed(seed, hash) && winners.every(({ ticket }, i) => ticket === again[i]);
  return (
    <div className="mt-4">
      {winners.some(({ ticket }) => ticket === myTicket) && (
        <div className="mb-4">
          <Notice tone="good" title={t("challenge.won")}>
            {t("challenge.wonText")}
          </Notice>
        </div>
      )}
      <h3 className="mb-2 text-xl">{t("challenge.winners")}</h3>
      <ol className="flex flex-wrap gap-2">
        {winners.map(({ place, ticket }) => (
          <li key={place} className="tag" dir="ltr" lang="en">
            {ticket}
          </li>
        ))}
      </ol>
      <p className={`mt-3 font-semibold ${isFair ? "text-good" : "text-bad"}`}>{t(isFair ? "challenge.fair" : "challenge.notFair")}</p>
      <details className="mt-2">
        <summary className="link link-row">{t("challenge.drawHow")}</summary>
        <p>{t("challenge.drawAfter")}</p>
        <h4 className="mt-3">{t("challenge.seed")}</h4>
        {code(seed)}
        <h4 className="mt-3">{t("challenge.seedHash")}</h4>
        {code(hash)}
        <h4 className="mt-3">{t("challenge.tickets", { count: tickets.length })}</h4>
        {code(tickets.join(" "))}
      </details>
    </div>
  );
}

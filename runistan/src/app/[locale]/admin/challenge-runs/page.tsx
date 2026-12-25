import { AdminPage, adminMetadata } from "@/components/admin/admin-page";
import { AskedBy, Decision, Queue } from "@/components/admin/queue";
import { AppLink } from "@/components/link";
import { Name } from "@/components/text";
import { getTranslate } from "@/i18n/server";
import { decideRun } from "@/lib/actions/challenges";
import { requireAdmin } from "@/lib/auth";
import { listRunsToDecide } from "@/lib/data/challenges";
import { formatDay, formatKm, formatPace } from "@/lib/format";
import { formatDuration } from "@/lib/results/duration";

export const generateMetadata = adminMetadata("admin.challengeRuns");

type Reason = "outside_dates" | "same_image" | "too_fast" | "not_sure";

export default async function ChallengeRunsPage() {
  await requireAdmin();
  const [t, { waiting, decided }] = await Promise.all([getTranslate(), listRunsToDecide()]);
  return (
    <AdminPage title={t("admin.challengeRuns")} path="/challenge-runs">
      <p className="mb-5">{t("admin.challengeRunsNote")}</p>
      <Queue waiting={waiting} decided={decided}>
        {(run) => (
          <>
            <p className="text-lg">
              <AppLink href={`/challenges/${run.member.challenge.slug}`} className="link">
                <Name>{run.member.challenge.name}</Name>
              </AppLink>
            </p>
            <AskedBy person={run.member.person} />
            <p className="mt-2 font-number text-3xl leading-tight font-bold rtl:leading-loose">
              {t("challenge.runLine", { km: formatKm(t, Number(run.km)), time: formatDuration(run.seconds) })}
            </p>
            <ul className="dots text-soft">
              <li>{formatDay(t, run.run_day, "plain")}</li>
              <li>{t("run.paceOne", { from: formatPace(Math.round(run.seconds / Number(run.km))) })}</li>
            </ul>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {run.reasons.map((reason) => (
                <li key={reason} className="tag">
                  {t(`admin.reason.${reason as Reason}`)}
                </li>
              ))}
            </ul>
            {run.screenshot ? (
              <a href={`/screenshot/${run.id}`} target="_blank" rel="noopener" className="mt-3 inline-block">
                {/* eslint-disable-next-line @next/next/no-img-element -- a private picture, never cached */}
                <img src={`/screenshot/${run.id}`} alt={t("admin.screenshotAlt")} loading="lazy" className="max-h-96 min-h-24 rounded-card border border-line" />
              </a>
            ) : (
              <p className="mt-3 text-soft">{t("admin.screenshotGone")}</p>
            )}
            {!run.member.challenge.drawn_at && (
              <Decision status={run.status} approve={decideRun.bind(null, t.locale, run.id, true)} reject={decideRun.bind(null, t.locale, run.id, false)} />
            )}
          </>
        )}
      </Queue>
    </AdminPage>
  );
}

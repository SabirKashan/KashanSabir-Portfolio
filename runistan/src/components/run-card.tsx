import { getTranslate } from "@/i18n/server";
import type { Run } from "@/lib/data/runs";
import { clockParts, formatKm, formatTime } from "@/lib/format";
import { RunTypeIcon } from "./icons";
import { AppLink } from "./link";
import { Big, Name } from "./text";

/** The start time is the largest thing on the bib of a run. */
export async function RunTime({ run }: { run: Pick<Run, "starts_at" | "time_is_approximate" | "status"> }) {
  const t = await getTranslate();
  const start = new Date(run.starts_at);
  const cancelled = run.status === "cancelled";
  return (
    <div className={cancelled ? "text-soft" : undefined}>
      {run.time_is_approximate && <span className="block text-lg leading-tight font-semibold">{t("time.aboutShort")}</span>}
      <time dateTime={run.starts_at} className="bib-number block">
        <Big text={formatTime(t, start)} number={clockParts(t, start).time} struck={cancelled} />
      </time>
    </div>
  );
}

/** What this visitor said to a run. A leader does not have to ask, so for a leader "approved" is just "coming". */
export function answerKey(run: Pick<Run, "women_only" | "can_manage">, status: NonNullable<Run["my_status"]>) {
  const said = {
    coming: "run.youAreComing",
    waiting_for_approval: "run.youAreWaiting",
    approved: run.women_only && !run.can_manage ? "run.youAreApproved" : "run.youAreComing",
    declined: "run.youAreDeclined",
  } as const;
  return said[status];
}

/** Cancelled, started, changed or women only. */
export async function RunTags({ run, now }: { run: Run; now: Date }) {
  const t = await getTranslate();
  const cancelled = run.status === "cancelled";
  const started = !cancelled && new Date(run.starts_at) <= now;
  return (
    <>
      {cancelled && <span className="tag border-bad bg-bad text-card">{t("runs.cancelled")}</span>}
      {started && <span className="tag">{t("runs.started")}</span>}
      {run.edited && !cancelled && <span className="tag">{t("runs.changed")}</span>}
      {run.women_only && <span className="tag">{t("runs.womenOnly")}</span>}
    </>
  );
}

export async function RunCard({ run, now }: { run: Run; now: Date }) {
  const t = await getTranslate();
  return (
    <article className="bib">
      <p className="bib-band">
        <span className="me-auto">
          <Name>{run.club_name}</Name>
        </span>
        <RunTags run={run} now={now} />
      </p>
      <div className="flex items-end justify-between gap-1">
        <RunTime run={run} />
        <span className="hidden text-bar min-[22rem]:block rtl:hidden min-[27rem]:rtl:block">
          <RunTypeIcon type={run.run_type} />
        </span>
      </div>
      <h3 className="mt-3 text-2xl">
        <AppLink href={`/runs/${run.id}`} className="bib-link">
          <Name>{run.title}</Name>
        </AppLink>
      </h3>
      <p>
        <Name>{run.meeting_point ?? run.area}</Name>
      </p>
      <ul className="dots mt-1 text-soft">
        <li>{t(`runType.${run.run_type}`)}</li>
        {run.distance_km !== null && <li>{formatKm(t, run.distance_km)}</li>}
        {run.level && <li>{t(`level.${run.level}`)}</li>}
        {run.coming_count > 0 && <li className="font-semibold text-ink">{t("runs.people", { count: run.coming_count })}</li>}
      </ul>
    </article>
  );
}

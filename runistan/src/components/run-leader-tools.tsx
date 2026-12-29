import { getTranslate } from "@/i18n/server";
import { answerRequest, editRun, setRunStatus } from "@/lib/actions/runs";
import { getEditableRun, listRunRequests, type Run, type RunRequest } from "@/lib/data/runs";
import { formatDay } from "@/lib/format";
import { dayOf, timeInputValue } from "@/lib/time";
import { ActionForm } from "./action-form";
import { Submit, TextArea, TextField } from "./fields";
import { AppLink } from "./link";
import { Section } from "./page";
import { Empty, Name } from "./text";

/** For the club leader and the admin: answer requests, and change or cancel this one date. */
export async function RunLeaderTools({ run }: { run: Run }) {
  const t = await getTranslate();
  const [session, requests] = await Promise.all([getEditableRun(run.id), run.women_only ? listRunRequests(run.id) : []]);
  if (!session) return null;
  const start = new Date(session.starts_at);
  const cancelled = run.status === "cancelled";

  return (
    <div className="mt-10 rounded-card border-2 border-ink bg-card px-5 pb-5">
      <Section title={t("run.leaderTitle")}>
        {run.women_only && (
          <div className="mb-8">
            <h3 className="mb-2 text-xl">{t("run.requests")}</h3>
            {requests.length > 0 ? (
              <ul className="divide-y divide-line border-y border-line">
                {requests.map((request) => (
                  <li key={request.user_id} className="py-3">
                    <Request run={run} request={request} />
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>{t("run.noRequests")}</Empty>
            )}
          </div>
        )}

        <h3 className="text-xl">{t("run.editTitle")}</h3>
        <p className="mt-1 text-soft">{t("run.editNote", { date: formatDay(t, dayOf(start)) })}</p>

        <ActionForm action={setRunStatus.bind(null, t.locale, run.id, cancelled ? "scheduled" : "cancelled")} className="mt-3">
          <Submit look={cancelled ? "plain" : "bad"} className="w-full">
            {t(cancelled ? "run.restoreThis" : "run.cancelThis")}
          </Submit>
        </ActionForm>

        <ActionForm action={editRun.bind(null, t.locale, run.id)} className="mt-6 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <TextField type="date" name="day" label={t("run.newDate")} defaultValue={dayOf(start)} />
            <TextField type="time" name="time" label={t("run.newTime")} defaultValue={timeInputValue(start)} />
          </div>
          <TextArea
            name="note"
            label={t("run.newNote")}
            hint={t(run.women_only ? "run.newNoteHintWomen" : "run.newNoteHint")}
            optional
            maxLength={300}
            dir="auto"
            defaultValue={session.note ?? ""}
          />
          <p className="text-sm text-soft">{t("run.usual")}</p>
          <TextField name="meeting_point" label={t("run.newPlace")} optional maxLength={160} dir="auto" defaultValue={session.meeting_point ?? ""} />
          <TextField name="area" label={t("run.newArea")} optional maxLength={80} dir="auto" defaultValue={session.area ?? ""} />
          <TextField type="url" name="map_url" label={t("run.newMap")} optional dir="ltr" defaultValue={session.map_url ?? ""} />
          <Submit className="w-full">{t("run.save")}</Submit>
        </ActionForm>
      </Section>
    </div>
  );
}

async function Request({ run, request }: { run: Run; request: RunRequest }) {
  const t = await getTranslate();
  const name = <Name>{request.display_name ?? t("run.someone")}</Name>;
  const answers = [
    { status: "approved", label: t("run.approve"), said: t("run.approved") },
    { status: "declined", label: t("run.decline"), said: t("run.declined") },
  ] as const;
  return (
    <>
      <p className="mb-2 font-semibold">
        {request.handle ? (
          <AppLink href={`/r/${request.handle}`} className="link link-row">
            {name}
          </AppLink>
        ) : (
          name
        )}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        {answers.map(({ status, label, said }) =>
          request.status === status ? (
            <span key={status} className="tag">
              {said}
            </span>
          ) : (
            <ActionForm key={status} action={answerRequest.bind(null, t.locale, run.id, request.user_id, status)}>
              <Submit>{label}</Submit>
            </ActionForm>
          ),
        )}
      </div>
    </>
  );
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { Submit } from "@/components/fields";
import { AppLink, OutLink } from "@/components/link";
import { BackField, Page, Section } from "@/components/page";
import { RunTags, RunTime } from "@/components/run-card";
import { RunLeaderTools } from "@/components/run-leader-tools";
import { WhatsAppButton } from "@/components/share";
import { Fact, Facts, Name, Notice, Words } from "@/components/text";
import { getTranslate } from "@/i18n/server";
import type { Translate } from "@/i18n/translate";
import { joinRun, leaveRun } from "@/lib/actions/runs";
import { getUser } from "@/lib/auth";
import { cityName, listCities } from "@/lib/data/places";
import { getRun, listPeopleComing, type Run } from "@/lib/data/runs";
import { formatDay, formatDayFromNow, formatKm, formatPaceRange, formatTime } from "@/lib/format";
import { mapLink } from "@/lib/links";
import { pageMetadata } from "@/lib/metadata";
import { dayOf } from "@/lib/time";

/** The button for the QR code is there on the day of the run. */
const QR_SHOWN = 12 * 60 * 60 * 1000;

const when = (t: Translate, run: Run) => {
  const start = new Date(run.starts_at);
  return { day: formatDay(t, dayOf(start)), time: formatTime(t, start, run.time_is_approximate) };
};

export async function generateMetadata({ params }: PageProps<"/[locale]/runs/[id]">): Promise<Metadata> {
  const { id } = await params;
  const [t, run] = await Promise.all([getTranslate(), getRun(id)]);
  if (!run) notFound();
  const { day, time } = when(t, run);
  const comma = t.locale === "ur" ? "، " : ", ";
  return pageMetadata(t, {
    path: `/runs/${id}`,
    title: [run.status === "cancelled" ? t("runs.cancelled") : null, run.title, day].filter(Boolean).join(comma),
    // Only what everyone may see. The exact place of a women-only run is not in here.
    description: [time, run.meeting_point ?? run.area, run.club_name].join(comma),
    image: `run/${id}`,
    // A date is old after a week, so only the list of runs and the clubs belong in Google.
    index: false,
  });
}

export default async function RunPage({ params }: PageProps<"/[locale]/runs/[id]">) {
  const { id } = await params;
  const now = new Date();
  const [t, run, user, cities] = await Promise.all([getTranslate(), getRun(id), getUser(), listCities()]);
  if (!run) notFound();

  const start = new Date(run.starts_at);
  const city = cities.find(({ slug }) => slug === run.city_slug)!;
  const path = `/runs/${id}`;
  const { day, time } = when(t, run);
  const cancelled = run.status === "cancelled";
  const started = !cancelled && start <= now;

  return (
    <Page nav="runs" path={path}>
      <BackField>
        <AppLink href="/runs" className="link link-row">
          {t("run.backToAll")}
        </AppLink>
      </BackField>

      {cancelled && (
        <div className="mb-4" role="alert">
          <Notice tone="bad" title={t("run.cancelledTitle")}>
            {t("run.cancelledText", { date: day })}
          </Notice>
        </div>
      )}

      <article className="bib">
        <p className="bib-band">
          <span className="me-auto">{formatDayFromNow(t, dayOf(start), dayOf(now))}</span>
          <RunTags run={run} now={now} />
        </p>
        <RunTime run={run} />
        <h1 className="mt-4 text-3xl">
          <Name>{run.title}</Name>
        </h1>
        <AppLink href={`/clubs/${run.club_slug}`} className="link link-row">
          <Name>{run.club_name}</Name>
        </AppLink>
        {run.edited && !cancelled && <p className="mt-1 text-soft">{t("run.changedText")}</p>}

        {!cancelled && !started && (
          <div className="bib-strip">
            <Answer run={run} signedIn={user !== null} path={path} t={t} />
          </div>
        )}
      </article>

      {run.note && (
        <div className="mt-4">
          <Notice title={t("run.note")}>
            <Words>{run.note}</Words>
          </Notice>
        </div>
      )}

      <Section title={t(run.place_hidden ? "run.area" : "run.meetingPoint")}>
        <p className="text-xl font-semibold">
          <Name>{run.meeting_point ?? run.area}</Name>
        </p>
        {!run.place_hidden && !run.meeting_point?.includes(run.area) && (
          <p>
            <Name>{run.area}</Name>
          </p>
        )}
        <p className="text-soft">{cityName(t.locale, city)}</p>
        {run.place_hidden ? (
          <p className="mt-3">{t("run.placeHidden")}</p>
        ) : (
          <OutLink href={mapLink({ map_url: run.map_url, meeting_point: run.meeting_point! }, city.name)} className="button mt-3">
            {t("run.openMap")}
          </OutLink>
        )}
      </Section>

      <Section title={t("run.details")}>
        <Facts>
          <Fact term={t("run.type")}>{t(`runType.${run.run_type}`)}</Fact>
          <Fact term={t("run.distance")}>{run.distance_km === null ? t("run.notGiven") : formatKm(t, run.distance_km)}</Fact>
          <Fact term={t("run.pace")}>{formatPaceRange(t, run.pace_min, run.pace_max) ?? t("run.notGiven")}</Fact>
          <Fact term={t("run.level")}>{run.level === null ? t("run.notGiven") : t(`level.${run.level}`)}</Fact>
          <Fact term={t("run.cost")}>{t("run.free")}</Fact>
        </Facts>
      </Section>

      <Section title={t("run.peopleTitle")}>
        <People run={run} />
      </Section>

      <div className="mt-8">
        <WhatsAppButton path={path} text={t("runs.shareText", { title: run.title, club: run.club_name, date: day, time })} />
      </div>

      {run.can_manage && !cancelled && Math.abs(start.getTime() - now.getTime()) < QR_SHOWN && (
        <AppLink href={`/runs/${id}/qr`} className="button mt-8 w-full">
          {t("attend.show")}
        </AppLink>
      )}
      {run.can_manage && <RunLeaderTools run={run} />}
    </Page>
  );
}

/** "I'm coming", or what this visitor already said. The form keeps its place, so the focus stays on it. */
async function Answer({ run, signedIn, path, t }: { run: Run; signedIn: boolean; path: string; t: Translate }) {
  // The leader does not have to ask.
  const mustAsk = run.women_only && !run.can_manage;
  const join = t(mustAsk ? "run.joinWomen" : "run.join");
  const note = t(mustAsk ? "run.joinWomenNote" : "run.joinNote");
  if (!signedIn) {
    return (
      <>
        <AppLink href={`/sign-in?next=${encodeURIComponent(path)}`} className="button button-main w-full">
          {join}
        </AppLink>
        <p className="mt-2 text-sm text-soft">
          {t("run.signInNote")} {note}
        </p>
      </>
    );
  }

  const status = run.my_status;
  const said = {
    coming: "run.youAreComing",
    waiting_for_approval: "run.youAreWaiting",
    approved: mustAsk ? "run.youAreApproved" : "run.youAreComing",
    declined: "run.youAreDeclined",
  } as const;
  const action = status === null ? joinRun : leaveRun;
  return (
    <>
      <p role="status" className={status === null ? "" : `mb-3 text-lg font-semibold ${status === "coming" || status === "approved" ? "text-good" : ""}`}>
        {status !== null && t(said[status])}
      </p>
      {status !== "declined" && (
        <ActionForm action={action.bind(null, t.locale, run.id)}>
          <Submit look={status === null ? "main" : "plain"} className="w-full">
            {status === null ? join : t(status === "waiting_for_approval" ? "run.takeBack" : "run.leave")}
          </Submit>
        </ActionForm>
      )}
      {status === null && <p className="mt-2 text-sm text-soft">{note}</p>}
    </>
  );
}

/** Everyone sees how many people are coming. Only the people who are coming see the names. */
async function People({ run }: { run: Run }) {
  const t = await getTranslate();
  const amComing = run.my_status === "coming" || run.my_status === "approved";
  const people = amComing ? await listPeopleComing(run.id) : [];
  return (
    <>
      <p className="font-semibold">{run.coming_count > 0 ? t("runs.people", { count: run.coming_count }) : t("runs.nobody")}</p>
      {!amComing && run.coming_count > 0 && <p className="text-soft">{t("run.namesHidden")}</p>}
      {people.length > 0 && (
        <ul className="mt-2 divide-y divide-line border-y border-line">
          {people.map((person, i) => {
            const name = <Name>{person.display_name ?? t("run.someone")}</Name>;
            return (
              <li key={i} className="flex min-h-12 items-center gap-2">
                {person.handle ? (
                  <AppLink href={`/r/${person.handle}`} className="link link-row">
                    {name}
                  </AppLink>
                ) : (
                  <span>{name}</span>
                )}
                {person.is_me && <span className="tag">{t("run.you")}</span>}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

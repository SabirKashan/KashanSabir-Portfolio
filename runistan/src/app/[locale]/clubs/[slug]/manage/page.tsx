import { adminMetadata } from "@/components/admin/admin-page";
import { PencilIcon } from "@/components/icons";
import { AppLink } from "@/components/link";
import { ManagePage } from "@/components/manage-page";
import { Section } from "@/components/page";
import { WhatsAppButton } from "@/components/share";
import { Empty, Name, Notice } from "@/components/text";
import { getTranslate } from "@/i18n/server";
import { listClubWeeklyRuns, listMembers, requireLeader } from "@/lib/data/club-claims";
import { listRuns } from "@/lib/data/runs";
import { formatDay, formatTime, weekdayName } from "@/lib/format";
import { dayOf, fromPakistan } from "@/lib/time";

export const generateMetadata = adminMetadata("manage.title");

const WEEK = 7 * 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

export default async function ManageClubPage({ params, searchParams }: PageProps<"/[locale]/clubs/[slug]/manage">) {
  const [{ slug }, search] = await Promise.all([params, searchParams]);
  const club = await requireLeader(slug);
  const now = new Date();
  const [t, weekly, members, dates] = await Promise.all([
    getTranslate(),
    listClubWeeklyRuns(club.id),
    listMembers(club.id),
    // A run that has just begun is still here, because its leader shows the QR code then.
    listRuns(new Date(now.getTime() - 4 * HOUR), new Date(now.getTime() + WEEK), slug),
  ]);
  const waiting = members.filter(({ status }) => status === "pending").length;
  const path = `/clubs/${slug}`;

  return (
    <ManagePage club={club} path="" title={club.name} message={search.saved ? t("admin.saved") : null}>
      {club.status !== "approved" && (
        <Notice title={t(club.status === "pending" ? "manage.pendingTitle" : "manage.rejectedTitle")}>
          {t(club.status === "pending" ? "manage.pendingText" : "manage.rejectedText")}
        </Notice>
      )}

      <ul className="mt-5 grid grid-cols-2 gap-3">
        <li>
          <AppLink href={`${path}/manage/members`} className="panel block h-full p-4 hover:border-ink">
            <span className="block font-number text-5xl leading-none font-bold">{members.length - waiting}</span>
            <span className="link">{t("manage.members")}</span>
            {waiting > 0 && <span className="mt-1 block font-semibold text-bad">{t("manage.waiting", { count: waiting })}</span>}
          </AppLink>
        </li>
        <li>
          <AppLink href={`${path}/manage/edit`} className="panel flex h-full flex-col gap-3 p-4 hover:border-ink">
            <PencilIcon />
            <span className="link">{t("manage.edit")}</span>
          </AppLink>
        </li>
      </ul>

      <Section title={t("manage.week")}>
        {dates.length > 0 ? (
          <ul className="panel divide-y divide-line">
            {dates.map((run) => (
              <li key={run.id}>
                <AppLink href={`/runs/${run.id}`} className="block px-4 py-3 hover:bg-page">
                  <span className="flex flex-wrap justify-between gap-x-4 font-semibold">
                    <span>{formatDay(t, dayOf(new Date(run.starts_at)))}</span>
                    <span>{formatTime(t, new Date(run.starts_at), run.time_is_approximate)}</span>
                  </span>
                  <span className="block text-soft">
                    <Name>{run.title}</Name>
                  </span>
                  <span className={`block ${run.status === "cancelled" ? "font-semibold text-bad" : ""}`}>
                    {run.status === "cancelled"
                      ? t("runs.cancelled")
                      : run.coming_count > 0
                        ? t("runs.people", { count: run.coming_count })
                        : t("runs.nobody")}
                  </span>
                </AppLink>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>{t("manage.noDates")}</Empty>
        )}
        <p className="mt-2 text-sm text-soft">{t("manage.weekNote")}</p>
      </Section>

      <Section title={t("club.weeklyRuns")}>
        {weekly.length > 0 && (
          <ul className="panel mb-4 divide-y divide-line">
            {weekly.map((run) => (
              <li key={run.id}>
                <AppLink href={`${path}/manage/runs/${run.id}`} className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 px-4 py-2 hover:bg-page">
                  <span className="link">
                    <Name>{run.title}</Name>
                  </span>
                  <span className="text-soft">
                    {run.active
                      ? `${weekdayName(t, run.weekday)} ${formatTime(t, fromPakistan(dayOf(now), run.start_time), run.time_is_approximate)}`
                      : t("admin.run.stopped")}
                  </span>
                </AppLink>
              </li>
            ))}
          </ul>
        )}
        <AppLink href={`${path}/manage/runs/new`} className="button button-main w-full">
          {t("manage.addRun")}
        </AppLink>
      </Section>

      {club.status === "approved" && (
        <Section title={t("manage.invite")}>
          <p className="mb-3">{t("manage.inviteText")}</p>
          <WhatsAppButton path={path} text={t("manage.inviteMessage", { club: club.name })} />
        </Section>
      )}
    </ManagePage>
  );
}

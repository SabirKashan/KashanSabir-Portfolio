import { getUser } from "@/lib/auth";
import { getTranslate } from "@/i18n/server";
import { listMembers, listMyClubs } from "@/lib/data/club-claims";
import { listRuns } from "@/lib/data/runs";
import { formatDay, formatTime } from "@/lib/format";
import { dayOf } from "@/lib/time";
import { Crest } from "./icons";
import { AppLink } from "./link";
import { Name } from "./text";

const WEEK = 7 * 24 * 60 * 60 * 1000;

type Club = Awaited<ReturnType<typeof listMyClubs>>[number];

/** The clubs that the visitor leads. Empty for everyone else. */
export async function myClubs(): Promise<Club[]> {
  const user = await getUser();
  return user ? listMyClubs(user.id) : [];
}

/** For a leader: who waits, the next run, and the way to the club office. Only leaders ever get this box. */
export async function MyClub({ club, main = false }: { club: Club; main?: boolean }) {
  const now = new Date();
  const [t, members, runs] = await Promise.all([
    getTranslate(),
    listMembers(club.id),
    listRuns(now, new Date(now.getTime() + WEEK), club.slug),
  ]);
  const waiting = members.filter(({ status }) => status === "pending").length;
  const next = runs.find(({ status }) => status === "scheduled");

  return (
    <section className="bib">
      <p className="bib-band">
        <span className="me-auto">{t("club.mine")}</span>
        {club.status !== "approved" && (
          <span className="tag">{t(club.status === "pending" ? "manage.pendingTitle" : "manage.rejectedTitle")}</span>
        )}
      </p>
      <div className="flex items-center gap-4">
        <Crest name={club.name} />
        <h2 className="min-w-0 text-3xl">
          <AppLink href={`/clubs/${club.slug}`} className="link">
            <Name>{club.name}</Name>
          </AppLink>
        </h2>
      </div>
      {waiting > 0 && (
        <p className="mt-2">
          <AppLink href={`/clubs/${club.slug}/manage/members`} className="link link-row">
            {t("manage.waiting", { count: waiting })}
          </AppLink>
        </p>
      )}
      <p className="mt-2 mb-4">
        {next ? (
          <>
            <span className="font-semibold">{t("clubs.nextRun")}</span>{" "}
            {`${formatDay(t, dayOf(new Date(next.starts_at)))}${t.locale === "ur" ? "، " : ", "}${formatTime(t, new Date(next.starts_at), next.time_is_approximate)}`}
          </>
        ) : (
          <span className="text-soft">{t("manage.noDates")}</span>
        )}
      </p>
      <AppLink
        href={`/clubs/${club.slug}/manage`}
        aria-label={`${t("manage.title")}: ${club.name}`}
        className={`button w-full ${main ? "button-main" : ""}`}
      >
        {t("manage.title")}
      </AppLink>
    </section>
  );
}

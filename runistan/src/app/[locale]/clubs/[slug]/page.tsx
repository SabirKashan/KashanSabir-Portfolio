import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { SelectField, Submit, TextArea } from "@/components/fields";
import { Crest, Lanes } from "@/components/icons";
import { AppLink, OutLink } from "@/components/link";
import { Page, Section } from "@/components/page";
import { RunTime } from "@/components/run-card";
import { WhatsAppButton } from "@/components/share";
import { StructuredData } from "@/components/structured-data";
import { Empty, Name, Notice, Words } from "@/components/text";
import { joinLevels } from "@/config/running";
import { site } from "@/config/site";
import { localePath } from "@/i18n/config";
import { getTranslate } from "@/i18n/server";
import { claimClub, joinClub, leaveClub, takeBackClubClaim } from "@/lib/actions/clubs";
import { getMyProfile, getUser } from "@/lib/auth";
import { getClub, listCities, placeName, type Club } from "@/lib/data/places";
import { clubHasLeader, countMembers, getMyClubStatus, getMyMembership } from "@/lib/data/club-claims";
import { listRuns, type Run } from "@/lib/data/runs";
import { formatDayFromNow, formatTime, weekdayName } from "@/lib/format";
import { pageMetadata } from "@/lib/metadata";
import { clubData } from "@/lib/structured-data";
import { dayOf } from "@/lib/time";

const FOUR_WEEKS = 28 * 24 * 60 * 60 * 1000;

export async function generateMetadata({ params }: PageProps<"/[locale]/clubs/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const [t, club, cities] = await Promise.all([getTranslate(), getClub(slug), listCities()]);
  if (!club) notFound();
  const city = placeName(t.locale, cities.find(({ id }) => id === club.city_id)!, club.village);
  return pageMetadata(t, {
    path: `/clubs/${slug}`,
    title: club.name,
    description: club.about?.slice(0, 160) ?? t("club.shareText", { club: club.name, city }),
    image: `club/${slug}`,
  });
}

export default async function ClubPage({ params }: PageProps<"/[locale]/clubs/[slug]">) {
  const { slug } = await params;
  const now = new Date();
  const [t, club, cities, runs] = await Promise.all([
    getTranslate(),
    getClub(slug),
    listCities(),
    listRuns(now, new Date(now.getTime() + FOUR_WEEKS), slug),
  ]);
  if (!club) notFound();
  const members = await countMembers(club.id);

  const path = `/clubs/${slug}`;
  const cityRow = cities.find(({ id }) => id === club.city_id)!;
  const city = placeName(t.locale, cityRow, club.village);
  const next = runs.find(({ status }) => status === "scheduled");
  const links = [
    { href: club.website, label: t("club.website") },
    { href: club.instagram, label: t("club.instagram") },
    { href: club.strava_club, label: t("club.strava") },
  ].filter((link): link is { href: string; label: string } => link.href !== null);

  return (
    <Page nav="clubs" path={path}>
      <StructuredData data={clubData(club, cityRow.name, site.url + localePath(t.locale, path))} />
      <div className="field-of-play">
        <Lanes />
        <AppLink href="/clubs" className="link link-row">
          {t("clubs.backToAll")}
        </AppLink>
        <div className="mt-3 flex items-center gap-4">
          <Crest name={club.name} />
          <h1 className="min-w-0 text-4xl">
            <Name>{club.name}</Name>
          </h1>
        </div>
        <ul className="dots mt-3 text-mist">
          <li>{city}</li>
          {members > 0 && <li>{t("club.members", { count: members })}</li>}
        </ul>
        <p className="mt-3 flex flex-wrap gap-2">
          <span className="tag border-mist">{t(club.verified ? "clubs.verified" : "clubs.notVerified")}</span>
          {club.women_only && <span className="tag border-mist">{t("clubs.womenOnly")}</span>}
        </p>
        {!club.verified && <p className="mt-2 text-sm text-mist">{t("clubs.notVerifiedLong")}</p>}
      </div>

      {club.status !== "approved" && (
        <div className="mb-5">
          <Notice>{t("club.notPublic")}</Notice>
        </div>
      )}
      <Membership club={club} path={path} />

      <Section title={t("clubs.nextRun")}>
        {next ? (
          <article className="bib">
            <p className="bib-band">{formatDayFromNow(t, dayOf(new Date(next.starts_at)), dayOf(now))}</p>
            <RunTime run={next} />
            <h3 className="mt-3 text-2xl">
              <Name>{next.title}</Name>
            </h3>
            <p>
              <Name>{next.meeting_point ?? next.area}</Name>
            </p>
            <div className="bib-strip">
              <AppLink href={`/runs/${next.id}`} className="bib-link button button-main w-full">
                {t("club.seeRun")}
              </AppLink>
            </div>
          </article>
        ) : (
          <Empty>{t("clubs.noNextRun")}</Empty>
        )}
      </Section>

      {runs.length > 0 && (
        <Section title={t("club.weeklyRuns")}>
          <WeeklyRuns runs={runs} />
        </Section>
      )}

      <Section title={t("club.about")}>
        {club.about ? (
          <Words>{club.about}</Words>
        ) : (
          <p className="text-soft">{t("club.noAbout")}</p>
        )}
      </Section>

      <Section title={t("club.links")}>
        <ul>
          {links.map(({ href, label }) => (
            <li key={href}>
              <OutLink href={href} className="link link-row">
                {label}
              </OutLink>
            </li>
          ))}
        </ul>
        <p className="mt-1 mb-4 text-sm text-soft">{t("club.contactNote")}</p>
        <WhatsAppButton path={path} text={t("club.shareText", { club: club.name, city })} />
      </Section>

      <Section title={t("club.claimTitle")}>
        <ClaimClub club={club} path={path} />
      </Section>
    </Page>
  );
}

/** One line for each weekly run. It links to the next date, and shows the usual time when that date is different. */
async function WeeklyRuns({ runs }: { runs: Run[] }) {
  const t = await getTranslate();
  const weekly = [...new Set(runs.map((run) => run.weekly_run_id))]
    .map((id) => {
      const dates = runs.filter((run) => run.weekly_run_id === id);
      return { next: dates.find(({ status }) => status === "scheduled") ?? dates[0], usual: dates.find(({ edited }) => !edited) ?? dates[0] };
    })
    .sort((a, b) => a.usual.weekday - b.usual.weekday || a.usual.starts_at.localeCompare(b.usual.starts_at));

  return (
    <ul className="divide-y divide-line rounded-card border border-line bg-card">
      {weekly.map(({ next, usual }) => (
        <li key={next.weekly_run_id}>
          <AppLink href={`/runs/${next.id}`} className="block px-4 py-3 hover:bg-page">
            <span className="flex flex-wrap justify-between gap-x-4 font-semibold">
              <span>{t("club.everyWeek", { weekday: weekdayName(t, usual.weekday) })}</span>
              <span>{formatTime(t, new Date(usual.starts_at), usual.time_is_approximate)}</span>
            </span>
            <span className="block text-soft">
              <Name>{usual.title}</Name>
            </span>
          </AppLink>
        </li>
      ))}
    </ul>
  );
}

/** Leaders go to their own pages. Everyone else can ask to be a member. */
async function Membership({ club, path }: { club: Club; path: string }) {
  const t = await getTranslate();
  const user = await getUser();
  const [status, member] = user ? await Promise.all([getMyClubStatus(club.id, user.id), getMyMembership(club.id, user.id)]) : [null, null];
  if (status === "leader") {
    return (
      <AppLink href={`${path}/manage`} className="button w-full">
        {t("manage.title")}
      </AppLink>
    );
  }
  // Someone who has already asked keeps the answer and the button to take it back.
  if (!member && club.status === "approved" && !(await clubHasLeader(club.slug))) {
    const hasPage = club.website ?? club.instagram ?? club.strava_club;
    return (
      <p className="panel p-4">
        {t("club.noLeader")} {hasPage && t("club.noLeaderContact")}
      </p>
    );
  }
  if (!user) {
    return (
      <AppLink href={`/sign-in?next=${encodeURIComponent(path)}`} className="button w-full">
        {t("club.join")}
      </AppLink>
    );
  }
  if (member) {
    return (
      <>
        <p role="status" className="mb-3 text-lg font-semibold">
          {t(member === "member" ? "club.youAreIn" : "run.youAreWaiting")}
        </p>
        <ActionForm action={leaveClub.bind(null, t.locale, club.id)}>
          <Submit className="w-full">{t(member === "member" ? "club.leave" : "run.takeBack")}</Submit>
        </ActionForm>
      </>
    );
  }
  const me = await getMyProfile();
  if (!me?.display_name) {
    return (
      <>
        <p className="mb-3">{t("club.nameFirst")}</p>
        <AppLink href={`/settings?next=${encodeURIComponent(localePath(t.locale, path))}`} className="button w-full">
          {t("club.addName")}
        </AppLink>
      </>
    );
  }
  // The leaders see the city only after this form has said so, and never the city of someone under 18.
  const showsCity = me.is_adult === true && me.city_id !== null;
  return (
    <details>
      <summary className="button w-full">{t("club.join")}</summary>
      <ActionForm action={joinClub.bind(null, t.locale, club.id)} className="panel mt-3 space-y-4 p-4">
        <SelectField
          form="join"
          name="level"
          label={t("club.yourLevel")}
          empty={t("club.chooseLevel")}
          required
          defaultValue=""
          options={joinLevels.map((level) => ({ value: level, label: t(`level.${level}`) }))}
        />
        <TextArea form="join" name="message" label={t("club.aboutYou")} hint={t("club.aboutYouHint")} maxLength={300} rows={3} dir="auto" />
        {showsCity && <input type="hidden" name="city" value="yes" />}
        <p className="text-sm text-soft">{t(showsCity ? "club.joinNoteCity" : "club.joinNote")}</p>
        <Submit className="w-full">{t("club.sendRequest")}</Submit>
      </ActionForm>
    </details>
  );
}

async function ClaimClub({ club, path }: { club: Club; path: string }) {
  const t = await getTranslate();
  const user = await getUser();
  const status = user ? await getMyClubStatus(club.id, user.id) : null;
  if (status === "leader") return <p>{t("club.youLead")}</p>;
  if (status === "pending") {
    return (
      <>
        <p className="mb-3 font-semibold">{t("club.claimWaiting")}</p>
        <ActionForm action={takeBackClubClaim.bind(null, t.locale, club.id)}>
          <Submit>{t("run.takeBack")}</Submit>
        </ActionForm>
      </>
    );
  }
  return (
    <>
      <p className="mb-3">{t("club.claimText")}</p>
      {user ? (
        <ActionForm action={claimClub.bind(null, t.locale, club.id)} className="space-y-3">
          <TextArea name="message" label={t("club.claimMessage")} hint={t("club.claimHint")} maxLength={500} dir="auto" />
          <Submit>{t("club.claim")}</Submit>
        </ActionForm>
      ) : (
        <AppLink href={`/sign-in?next=${encodeURIComponent(path)}`} className="button">
          {t("club.claim")}
        </AppLink>
      )}
    </>
  );
}

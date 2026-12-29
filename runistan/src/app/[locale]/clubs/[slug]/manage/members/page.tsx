import { ActionForm } from "@/components/action-form";
import { adminMetadata } from "@/components/admin/admin-page";
import { Submit } from "@/components/fields";
import { AppLink } from "@/components/link";
import { ManagePage } from "@/components/manage-page";
import { Section } from "@/components/page";
import { Empty, Name } from "@/components/text";
import type { joinLevels } from "@/config/running";
import { getTranslate } from "@/i18n/server";
import { acceptMember, removeMember, setLeader } from "@/lib/actions/clubs";
import { listMembers, requireLeader } from "@/lib/data/club-claims";
import { cityName, listCities } from "@/lib/data/places";
import { formatDay } from "@/lib/format";
import { dayOf } from "@/lib/time";

export const generateMetadata = adminMetadata("manage.members");

type Member = Awaited<ReturnType<typeof listMembers>>[number];

export default async function MembersPage({ params }: PageProps<"/[locale]/clubs/[slug]/manage/members">) {
  const { slug } = await params;
  const club = await requireLeader(slug);
  const [t, everyone] = await Promise.all([getTranslate(), listMembers(club.id)]);
  const waiting = everyone.filter(({ status }) => status === "pending");
  const members = everyone.filter(({ status }) => status === "member");
  const leaders = members.filter((member) => member.is_leader).length;

  const list = (people: Member[]) => (
    <ul className="space-y-3">
      {people.map((person) => (
        <li key={person.user_id} className="panel p-4">
          <MemberRow person={person} clubId={club.id} isLastLeader={leaders === 1} />
        </li>
      ))}
    </ul>
  );
  return (
    <ManagePage club={club} path="/members" title={t("manage.members")} note={t("manage.membersNote")}>
      <Section title={t("manage.requests")}>{waiting.length > 0 ? list(waiting) : <Empty>{t("run.noRequests")}</Empty>}</Section>
      <Section title={t("manage.inClub", { count: members.length })}>{list(members)}</Section>
    </ManagePage>
  );
}

async function MemberRow({ person, clubId, isLastLeader }: { person: Member; clubId: string; isLastLeader: boolean }) {
  const [t, cities] = await Promise.all([getTranslate(), listCities()]);
  const city = cities.find(({ slug }) => slug === person.city_slug);
  const isWaiting = person.status === "pending";
  const name = <Name>{person.display_name ?? t("run.someone")}</Name>;
  return (
    <>
      <p className="flex flex-wrap items-center gap-2 text-lg font-semibold">
        {person.handle ? (
          <AppLink href={`/r/${person.handle}`} className="link link-row">
            {name}
          </AppLink>
        ) : (
          <span>{name}</span>
        )}
        {person.is_leader && <span className="tag">{t("manage.leader")}</span>}
        {person.is_me && <span className="tag">{t("run.you")}</span>}
      </p>
      <ul className="dots text-soft">
        {city && <li>{cityName(t.locale, city)}</li>}
        {person.level && <li>{t(`level.${person.level as (typeof joinLevels)[number]}`)}</li>}
        {(isWaiting || person.came_count > 0) && (
          <li>{person.came_count > 0 ? t("manage.came", { count: person.came_count }) : t("manage.neverCame")}</li>
        )}
      </ul>
      {isWaiting && (
        <>
          {person.message ? (
            <p dir="auto" className="mt-2 border-s-4 border-line ps-3 break-words whitespace-pre-line">
              {person.message}
            </p>
          ) : (
            <p className="mt-2 text-soft">{t("manage.noMessage")}</p>
          )}
          <p className="mt-2 text-sm text-soft">{t("manage.asked", { date: formatDay(t, dayOf(new Date(person.created_at))) })}</p>
        </>
      )}
      <div className="mt-3 flex flex-wrap gap-3">
        {person.status === "pending" && (
          <ActionForm action={acceptMember.bind(null, t.locale, clubId, person.user_id)}>
            <Submit>{t("run.approve")}</Submit>
          </ActionForm>
        )}
        {person.status === "member" && !(person.is_leader && isLastLeader) && (
          <ActionForm action={setLeader.bind(null, t.locale, clubId, person.user_id, !person.is_leader)}>
            <Submit>{t(person.is_leader ? "manage.takeLead" : "manage.makeLeader")}</Submit>
          </ActionForm>
        )}
        {!person.is_leader && (
          <ActionForm action={removeMember.bind(null, t.locale, clubId, person.user_id)}>
            <Submit look="bad">{t(person.status === "pending" ? "run.decline" : "manage.remove")}</Submit>
          </ActionForm>
        )}
      </div>
    </>
  );
}

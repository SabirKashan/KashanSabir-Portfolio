import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Lanes } from "@/components/icons";
import { AppLink } from "@/components/link";
import { MyClub, myClubs } from "@/components/my-clubs";
import { Page, Section } from "@/components/page";
import { ResultCard } from "@/components/result-card";
import { ShareCard } from "@/components/share-card";
import { WhatsAppButton } from "@/components/share";
import { Big, Empty, Name, Notice } from "@/components/text";
import { bestTimeGroups } from "@/config/running";
import { site } from "@/config/site";
import { getTranslate } from "@/i18n/server";
import { getMyProfile, getUser } from "@/lib/auth";
import { cityName, listCities } from "@/lib/data/places";
import { getProfile, listProfileResults, type Profile } from "@/lib/data/profiles";
import { listMyWaitingResults, type Result } from "@/lib/data/results";
import { pageMetadata } from "@/lib/metadata";
import { bestTimes, officialSeconds } from "@/lib/results/best-times";
import { formatDuration } from "@/lib/results/duration";

export async function generateMetadata({ params }: PageProps<"/[locale]/r/[handle]">): Promise<Metadata> {
  const { handle } = await params;
  const [t, profile] = await Promise.all([getTranslate(), getProfile(handle)]);
  if (!profile) notFound();
  const name = profile.display_name ?? t("profile.noName");
  return pageMetadata(t, {
    path: `/r/${handle}`,
    title: name,
    description: t("profile.description", { name }),
    image: `runner/${handle}`,
    index: false,
  });
}

export default async function ProfilePage({ params }: PageProps<"/[locale]/r/[handle]">) {
  const { handle } = await params;
  const [t, profile] = await Promise.all([getTranslate(), getProfile(handle)]);
  if (!profile) notFound();

  const [results, cities, waiting] = await Promise.all([
    listProfileResults(handle),
    listCities(),
    profile.is_me ? listWaiting() : [],
  ]);
  const city = cities.find(({ slug }) => slug === profile.city_slug);
  const name = profile.display_name ?? t("profile.noName");
  const best = bestTimes(results);

  return (
    <Page nav={profile.is_me ? "me" : undefined} path={`/r/${handle}`}>
      <div className="field-of-play">
        <Lanes />
        <h1 className="text-5xl">
          <Name>{name}</Name>
        </h1>
        <ul className="dots mt-2 text-mist">
        {city && <li>{cityName(t.locale, city)}</li>}
        {profile.club_slug && (
          <li>
            <AppLink href={`/clubs/${profile.club_slug}`} className="link">
              <Name>{profile.club_name!}</Name>
            </AppLink>
          </li>
        )}
        </ul>
      </div>
      {profile.is_me && <OwnerBar isPublic={profile.is_public} />}

      <section className="bib mt-5">
        <p className="bib-number [&_.bib-unit]:text-2xl">
          <Big text={t("profile.racesFinished", { count: results.length })} number={String(results.length)} />
        </p>
        <h2 className="bib-strip text-xl">{t("profile.bestTimes")}</h2>
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-4">
          {bestTimeGroups.map((group) => {
            const result = best[group];
            return (
              <div key={group}>
                <dt className="font-semibold text-soft">{t(`distance.${group}`)}</dt>
                <dd>
                  {result ? (
                    <AppLink href={`/results/${result.id}`} className="inline-flex min-h-12 items-center font-number text-4xl leading-none font-bold">
                      {formatDuration(officialSeconds(result)!)}
                    </AppLink>
                  ) : (
                    <span className="flex min-h-12 items-center text-soft">{t("profile.noBest")}</span>
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
      </section>

      <ProfileResults profile={profile} results={results} waiting={waiting} />

      {profile.is_me && results.length > 0 && (
        <Section title={t("result.cardTitle")}>
          <ShareCard result={results[0]} isPublic={profile.is_public} main />
        </Section>
      )}

      {profile.is_public && (
        <div className="mt-8">
          <WhatsAppButton
            path={`/r/${handle}`}
            text={t("profile.shareText", { name, site: t.locale === "ur" ? site.nameUr : site.name })}
          />
        </div>
      )}
    </Page>
  );
}

const listWaiting = async () => {
  const user = await getUser();
  return user ? listMyWaitingResults(user.id) : [];
};

/** Only the runner sees this: whether the page is private, and the way to the settings. */
async function OwnerBar({ isPublic }: { isPublic: boolean }) {
  const [t, me, clubs] = await Promise.all([getTranslate(), getMyProfile(), myClubs()]);
  return (
    <div className="mb-5">
      {!isPublic && (
        <Notice>
          <p>{t("profile.privateNote")}</p>
        </Notice>
      )}
      <ul className="flex flex-wrap gap-x-6">
        <li>
          <AppLink href="/settings" className="link link-row">
            {t(isPublic ? "profile.settings" : "profile.makePublic")}
          </AppLink>
        </li>
        {me?.role === "admin" && (
          <li>
            <AppLink href="/admin" className="link link-row">
              {t("nav.admin")}
            </AppLink>
          </li>
        )}
      </ul>
      <div className="mt-4 space-y-4">
        {clubs.map((club) => (
          <MyClub key={club.id} club={club} />
        ))}
        {clubs.length === 0 && (
          <section className="panel p-4">
            <h2 className="text-2xl">{t("clubs.title")}</h2>
            <p className="mt-1 mb-3">{t("clubs.joinIn")}</p>
            <div className="flex flex-wrap gap-2">
              <AppLink href="/clubs" className="button">
                {t("clubs.find")}
              </AppLink>
              <AppLink href="/clubs/new" className="button">
                {t("nav.addClub")}
              </AppLink>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

async function ProfileResults({ profile, results, waiting }: { profile: Profile; results: Result[]; waiting: Result[] }) {
  const t = await getTranslate();
  const find = (
    <AppLink href="/results" className={`button ${results.length === 0 || !profile.is_me ? "button-main" : ""}`}>
      {t("profile.find")}
    </AppLink>
  );
  return (
    <>
      <Section title={t("profile.resultsTitle")}>
        {results.length > 0 ? (
          <>
            <ul className="space-y-4">
              {results.map((result) => (
                <li key={result.id}>
                  <ResultCard result={result} heading="h3" lead="race" />
                </li>
              ))}
            </ul>
            <div className="mt-4">{find}</div>
          </>
        ) : (
          <Empty action={find}>{t(profile.is_me ? "profile.noResultsMine" : "profile.noResults")}</Empty>
        )}
      </Section>

      {waiting.length > 0 && (
        <Section title={t("profile.waitingTitle")}>
          <ul className="space-y-4">
            {waiting.map((result) => (
              <li key={result.id}>
                <ResultCard result={result} heading="h3" />
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}

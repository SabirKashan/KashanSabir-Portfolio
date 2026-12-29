import type { Metadata } from "next";
import { Crest } from "@/components/icons";
import { AppLink } from "@/components/link";
import { MyClub, myClubs } from "@/components/my-clubs";
import { Page, PageTitle } from "@/components/page";
import { Empty, Name } from "@/components/text";
import { getTranslate } from "@/i18n/server";
import { listCities, listClubs, placeName } from "@/lib/data/places";
import { listRuns } from "@/lib/data/runs";
import { formatDay, formatTime } from "@/lib/format";
import { pageMetadata } from "@/lib/metadata";
import { dayOf } from "@/lib/time";

const WEEK = 7 * 24 * 60 * 60 * 1000;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslate();
  return pageMetadata(t, { path: "/clubs", title: t("clubs.title"), description: t("clubs.description"), image: "clubs" });
}

export default async function ClubsPage() {
  const now = new Date();
  const [t, cities, clubs, runs, mine] = await Promise.all([
    getTranslate(),
    listCities(),
    listClubs(),
    listRuns(now, new Date(now.getTime() + WEEK)),
    myClubs(),
  ]);

  // A leader has their own clubs in the box at the top, so the list does not repeat them.
  const others = clubs.filter(({ id }) => !mine.some((club) => club.id === id));

  return (
    <Page nav="clubs" path="/clubs" wide>
      <PageTitle
        more={
          <AppLink href="/clubs/new" className={`button mt-4 ${mine.length > 0 ? "" : "button-main"}`}>
            {t("nav.addClub")}
          </AppLink>
        }
      >
        {t("clubs.title")}
      </PageTitle>
      {mine.length > 0 && (
        <ul className="mb-8 grid gap-4 md:grid-cols-2">
          {mine.map((club) => (
            <li key={club.id}>
              <MyClub club={club} main />
            </li>
          ))}
        </ul>
      )}
      {clubs.length === 0 && <Empty>{t("clubs.none")}</Empty>}
      {mine.length > 0 && others.length > 0 && <h2 className="heading-line mb-4 text-3xl">{t("clubs.others")}</h2>}
      <ul className="grid gap-4 md:grid-cols-2">
        {others.map((club) => {
          const next = runs.find((run) => run.club_slug === club.slug && run.status === "scheduled");
          const city = cities.find(({ id }) => id === club.city_id)!;
          return (
            <li key={club.id}>
              <article className="bib h-full">
                <p className="bib-band">
                  <span className="me-auto">{placeName(t.locale, city, club.village)}</span>
                  <span className="tag">{t(club.verified ? "clubs.verified" : "clubs.notVerified")}</span>
                  {club.women_only && <span className="tag">{t("clubs.womenOnly")}</span>}
                </p>
                <div className="flex items-center gap-4">
                  <Crest name={club.name} />
                  <h2 className="min-w-0 text-3xl">
                    <AppLink href={`/clubs/${club.slug}`} className="bib-link">
                      <Name>{club.name}</Name>
                    </AppLink>
                  </h2>
                </div>
                <p className="mt-2">
                  {next ? (
                    <>
                      <span className="font-semibold">{t("clubs.nextRun")}</span>{" "}
                      {`${formatDay(t, dayOf(new Date(next.starts_at)))}${t.locale === "ur" ? "، " : ", "}${formatTime(t, new Date(next.starts_at), next.time_is_approximate)}`}
                    </>
                  ) : (
                    <span className="text-soft">{t("clubs.noNextRun")}</span>
                  )}
                </p>
              </article>
            </li>
          );
        })}
      </ul>
    </Page>
  );
}

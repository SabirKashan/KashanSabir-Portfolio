import { AdminPage, adminMetadata } from "@/components/admin/admin-page";
import { AppLink } from "@/components/link";
import { Section } from "@/components/page";
import { getTranslate } from "@/i18n/server";
import { requireAdmin } from "@/lib/auth";
import { countWaiting } from "@/lib/data/admin";

export const generateMetadata = adminMetadata("admin.title");

export default async function AdminHome() {
  await requireAdmin();
  const [t, claims, reviews, clubClaims, hideRequests, clubs, races, challengeRuns, teams] = await Promise.all([
    getTranslate(),
    countWaiting("result_claims"),
    countWaiting("race_reviews"),
    countWaiting("club_claims"),
    countWaiting("hide_requests"),
    countWaiting("clubs"),
    countWaiting("race_suggestions"),
    countWaiting("challenge_runs"),
    countWaiting("teams"),
  ]);
  // Requests to hide a result come first, because they are about someone's privacy.
  const waiting = [
    { href: "/admin/hide-requests", label: t("admin.hideRequests"), count: hideRequests },
    { href: "/admin/claims", label: t("admin.resultClaims"), count: claims },
    { href: "/admin/reviews", label: t("admin.reviews"), count: reviews },
    { href: "/admin/club-claims", label: t("admin.clubClaims"), count: clubClaims },
    { href: "/admin/club-requests", label: t("admin.clubRequests"), count: clubs },
    { href: "/admin/race-requests", label: t("admin.raceRequests"), count: races },
    { href: "/admin/challenge-runs", label: t("admin.challengeRuns"), count: challengeRuns },
    { href: "/admin/teams", label: t("admin.teams"), count: teams },
  ];
  const manage = [
    { href: "/admin/races", label: t("admin.races") },
    { href: "/admin/runs", label: t("admin.runs") },
    { href: "/admin/clubs", label: t("admin.clubs") },
    { href: "/admin/challenges", label: t("nav.challenges") },
    { href: "/admin/league", label: t("nav.league") },
    { href: "/admin/import", label: t("admin.import") },
    { href: "/admin/results", label: t("admin.hideResult") },
  ];

  return (
    <AdminPage title={t("admin.title")} path="">
      <Section title={t("admin.waiting")}>
        <ul className="divide-y divide-line rounded-card border border-line bg-card">
          {waiting.map(({ href, label, count }) => (
            <li key={href}>
              <AppLink href={href} className="flex min-h-14 items-center justify-between gap-4 px-4 hover:bg-page">
                <span className="link">{label}</span>
                <span className={`font-number text-3xl leading-none font-bold ${count === 0 ? "text-soft" : ""}`}>{count}</span>
              </AppLink>
            </li>
          ))}
        </ul>
      </Section>
      <Section title={t("admin.manage")}>
        <ul className="divide-y divide-line rounded-card border border-line bg-card">
          {manage.map(({ href, label }) => (
            <li key={href}>
              <AppLink href={href} className="flex min-h-14 items-center px-4 hover:bg-page">
                <span className="link">{label}</span>
              </AppLink>
            </li>
          ))}
        </ul>
      </Section>
    </AdminPage>
  );
}

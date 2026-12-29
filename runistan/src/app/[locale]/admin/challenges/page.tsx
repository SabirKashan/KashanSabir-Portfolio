import { AdminPage, adminMetadata } from "@/components/admin/admin-page";
import { AppLink } from "@/components/link";
import { Empty, Name } from "@/components/text";
import { getTranslate } from "@/i18n/server";
import { requireAdmin } from "@/lib/auth";
import { listChallengesAndDrafts, phaseOf } from "@/lib/data/challenges";
import { dayOf } from "@/lib/time";

export const generateMetadata = adminMetadata("nav.challenges");

export default async function AdminChallengesPage() {
  await requireAdmin();
  const today = dayOf(new Date());
  const [t, challenges] = await Promise.all([getTranslate(), listChallengesAndDrafts()]);
  return (
    <AdminPage title={t("nav.challenges")} path="/challenges">
      <AppLink href="/admin/challenges/new" className="button button-main mb-5 w-full">
        {t("admin.challenge.add")}
      </AppLink>
      {challenges.length === 0 ? (
        <Empty>{t("admin.challenge.none")}</Empty>
      ) : (
        <ul className="panel divide-y divide-line">
          {challenges.map((challenge) => (
            <li key={challenge.id}>
              <AppLink href={`/admin/challenges/${challenge.slug}`} className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 px-4 py-2 hover:bg-page">
                <span className="link">
                  <Name>{challenge.name}</Name>
                </span>
                <span className="text-soft">
                  {t(challenge.published ? `challenge.title.${phaseOf(challenge, today)}` : "admin.challenge.draftShort")}
                </span>
              </AppLink>
            </li>
          ))}
        </ul>
      )}
    </AdminPage>
  );
}

import { AdminPage, adminMetadata } from "@/components/admin/admin-page";
import { AskedBy, Decision, Queue } from "@/components/admin/queue";
import { AppLink } from "@/components/link";
import { Name, Words } from "@/components/text";
import { getTranslate } from "@/i18n/server";
import { decideReview } from "@/lib/actions/admin";
import { requireAdmin } from "@/lib/auth";
import { listReviewsToDecide } from "@/lib/data/admin";
import { reviewScores } from "@/lib/data/reviews";

export const generateMetadata = adminMetadata("admin.reviews");

export default async function ReviewsPage() {
  await requireAdmin();
  const [t, { waiting, decided }] = await Promise.all([getTranslate(), listReviewsToDecide()]);
  return (
    <AdminPage title={t("admin.reviews")} path="/reviews">
      <Queue waiting={waiting} decided={decided}>
        {(review) => (
          <>
            <p className="text-lg">
              <AppLink href={`/races/${review.race.slug}`} className="link">
                <Name>{review.race.name}</Name>
              </AppLink>
            </p>
            <AskedBy person={review.person} />
            <ul className="dots text-soft">
              {reviewScores.map((name) => (
                <li key={name}>
                  {t(`reviews.${name}`)} <span className="font-semibold text-ink">{review[name]}</span>
                </li>
              ))}
            </ul>
            {review.body && (
              <Words className="mt-2">{review.body}</Words>
            )}
            <Decision
              status={review.status}
              approve={decideReview.bind(null, t.locale, review.id, "approved")}
              reject={decideReview.bind(null, t.locale, review.id, "rejected")}
            />
          </>
        )}
      </Queue>
    </AdminPage>
  );
}

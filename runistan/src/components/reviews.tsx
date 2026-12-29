import { getTranslate } from "@/i18n/server";
import { deleteReview, saveReview } from "@/lib/actions/results";
import { getUser } from "@/lib/auth";
import type { Race } from "@/lib/data/races";
import { getMyReview, getReviewSummary, listReviews, reviewScores, type Review } from "@/lib/data/reviews";
import { formatDay } from "@/lib/format";
import { isPast } from "@/lib/races";
import { dayOf } from "@/lib/time";
import { ActionForm } from "./action-form";
import { Submit, TextArea } from "./fields";
import { AppLink } from "./link";
import { Section } from "./page";
import { Empty, Name, Words } from "./text";

/** Reviews of one race. They open the day after it, for runners with an approved result. */
export async function Reviews({ race, path }: { race: Race; path: string }) {
  const t = await getTranslate();
  const isOpen = race.date_confirmed && isPast(race, dayOf(new Date()));
  if (!isOpen) {
    return (
      <Section title={t("reviews.title")}>
        <p className="text-soft">{t("reviews.notOpen")}</p>
      </Section>
    );
  }

  const user = await getUser();
  const [reviews, summary, my] = await Promise.all([
    listReviews(race.id),
    getReviewSummary(race.id),
    user ? getMyReview(race.id, user.id) : null,
  ]);

  return (
    <Section title={t("reviews.title")}>
      {summary.course !== null ? (
        <div className="bib">
          <p className="mb-3 font-semibold">{t("reviews.average", { count: summary.review_count })}</p>
          <dl className="grid grid-cols-3 gap-3 sm:grid-cols-5">
            {reviewScores.map((name) => (
              <div key={name} className="flex flex-col-reverse">
                <dt className="text-sm text-soft">{t(`reviews.${name}`)}</dt>
                <dd className="font-number text-4xl leading-none font-bold">{summary[name]!.toFixed(1)}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : reviews.length > 0 ? (
        <p className="text-soft">{t("reviews.averageLater")}</p>
      ) : (
        <Empty>{t("reviews.none")}</Empty>
      )}

      {reviews.length > 0 && (
        <ul className="mt-4 divide-y divide-line border-y border-line">
          {reviews.map((review) => (
            <li key={review.id} className="py-4">
              <ReviewText review={review} />
            </li>
          ))}
        </ul>
      )}

      {my?.mine || my?.canReview ? (
        <ReviewForm raceId={race.id} mine={my.mine} />
      ) : (
        <p className="mt-4 text-sm text-soft">
          {t("reviews.onlyFinishers")}{" "}
          {!user && (
            <AppLink href={`/sign-in?next=${encodeURIComponent(path)}`} className="link">
              {t("signIn.title")}
            </AppLink>
          )}
        </p>
      )}
    </Section>
  );
}

async function ReviewText({ review }: { review: Review }) {
  const t = await getTranslate();
  return (
    <>
      <p className="flex flex-wrap items-center justify-between gap-x-4 font-semibold">
        {review.reviewer_handle ? (
          <AppLink href={`/r/${review.reviewer_handle}`} className="link link-row">
            <Name>{review.reviewer_name ?? t("profile.noName")}</Name>
          </AppLink>
        ) : (
          <span>{t("reviews.writer")}</span>
        )}
        <span className="font-normal text-soft">{formatDay(t, dayOf(new Date(review.created_at)), "plain")}</span>
      </p>
      <ul className="dots text-soft">
        {reviewScores.map((name) => (
          <li key={name}>
            {t(`reviews.${name}`)} <span className="font-semibold text-ink">{review[name]}</span>
          </li>
        ))}
      </ul>
      {review.body && (
        <Words className="mt-1">{review.body}</Words>
      )}
    </>
  );
}

type Mine = Awaited<ReturnType<typeof getMyReview>>["mine"];

async function ReviewForm({ raceId, mine }: { raceId: string; mine: Mine }) {
  const t = await getTranslate();
  const status = mine && ({ pending: "reviews.waiting", approved: "reviews.approved", rejected: "reviews.rejected" } as const)[mine.status as "pending"];
  return (
    <div className="mt-6 rounded-card border border-line bg-card p-4">
      <h3 className="text-xl">{t(mine ? "reviews.edit" : "reviews.write")}</h3>
      {status && <p className="mt-1 font-semibold">{t(status)}</p>}
      <ActionForm action={saveReview.bind(null, t.locale, raceId)} className="mt-3 space-y-4">
        <p className="text-sm text-soft">{t("reviews.low")}</p>
        {reviewScores.map((name) => (
          <fieldset key={name}>
            <legend className="font-semibold">{t(`reviews.${name}`)}</legend>
            <div className="mt-1 flex gap-1.5">
              {[1, 2, 3, 4, 5].map((score) => (
                <label key={score} className="flex-1">
                  <input type="radio" name={name} value={score} required defaultChecked={mine?.[name] === score} className="peer sr-only" />
                  <span className="flex min-h-12 items-center justify-center rounded-button border-2 border-soft font-number text-xl font-bold peer-checked:border-ink peer-checked:bg-ink peer-checked:text-card peer-focus-visible:outline-3 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-ink">
                    {score}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <TextArea name="body" label={t("reviews.body")} hint={t("reviews.bodyHint")} optional maxLength={300} defaultValue={mine?.body ?? ""} dir="auto" />
        <Submit look="main" className="w-full">
          {t("reviews.send")}
        </Submit>
      </ActionForm>
      {mine && (
        <ActionForm action={deleteReview.bind(null, t.locale, raceId)} className="mt-3">
          <Submit look="bad" className="w-full">
            {t("reviews.delete")}
          </Submit>
        </ActionForm>
      )}
    </div>
  );
}

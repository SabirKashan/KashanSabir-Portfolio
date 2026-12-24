import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { Submit, TextArea, TextField } from "@/components/fields";
import { AppLink } from "@/components/link";
import { Page, Section } from "@/components/page";
import { FinishTime } from "@/components/result-card";
import { ShareCard } from "@/components/share-card";
import { Fact, Facts, Name } from "@/components/text";
import { getTranslate } from "@/i18n/server";
import { askToHide, claimResult, takeBackClaim } from "@/lib/actions/results";
import { getMyProfile, getUser } from "@/lib/auth";
import { getMyClaim, getResult, type Result } from "@/lib/data/results";
import { formatDay } from "@/lib/format";
import { pageMetadata } from "@/lib/metadata";
import { officialSeconds } from "@/lib/results/best-times";
import { formatDuration } from "@/lib/results/duration";

export async function generateMetadata({ params }: PageProps<"/[locale]/results/[id]">): Promise<Metadata> {
  const { id } = await params;
  const [t, result] = await Promise.all([getTranslate(), getResult(id)]);
  if (!result) notFound();
  return pageMetadata(t, {
    path: `/results/${id}`,
    title: t("result.title", { name: result.name }),
    description: [formatDuration(officialSeconds(result)!), t.data(result.distance_label), result.race_name].join(
      t.locale === "ur" ? "، " : ", ",
    ),
    image: `result/${id}`,
    index: false,
  });
}

export default async function ResultPage({ params }: PageProps<"/[locale]/results/[id]">) {
  const { id } = await params;
  const [t, result, user] = await Promise.all([getTranslate(), getResult(id), getUser()]);
  if (!result) notFound();
  const claim = user && (await getMyClaim(id, user.id));
  const isMine = claim?.status === "approved";

  return (
    <Page nav="results" path={`/results/${id}`}>
      <AppLink href={`/races/${result.race_slug}#results`} className="link link-row">
        <Name>{result.race_name}</Name>
      </AppLink>

      <article className="bib">
        <p className="mb-2 flex flex-wrap justify-between gap-x-4 font-semibold">
          <span>
            <Name>{t.data(result.distance_label)}</Name>
          </span>
          <span className="text-soft">{formatDay(t, result.race_date, "plain")}</span>
        </p>
        <FinishTime result={result} />
        <h1 className="mt-4 text-3xl">
          <Name>{result.name}</Name>
        </h1>
        <p>{t("results.bib", { bib: result.bib })}</p>
        <div className="bib-strip">
          <Claim result={result} status={claim?.status ?? null} signedIn={user !== null} />
        </div>
      </article>

      <div className="mt-6">
        <Facts>
          {result.overall_rank !== null && <Fact term={t("card.rank")}>{result.overall_rank}</Fact>}
          {result.gender_rank !== null && result.gender && (
            <Fact term={t("results.genderRank")}>
              {t(result.gender === "M" ? "results.genderRankM" : "results.genderRankF", { rank: result.gender_rank })}
            </Fact>
          )}
          {result.chip_seconds !== null && <Fact term={t("results.chip")}>{formatDuration(result.chip_seconds)}</Fact>}
          {result.gun_seconds !== null && <Fact term={t("results.gun")}>{formatDuration(result.gun_seconds)}</Fact>}
        </Facts>
        {result.chip_seconds === null && <p className="mt-2 text-sm text-soft">{t("results.gunOnly")}</p>}
      </div>

      {isMine && (
        <Section title={t("result.cardTitle")}>
          <ShareCard result={result} isPublic={(await getMyProfile())?.is_public ?? false} main />
        </Section>
      )}

      <Section title={t("result.hideTitle")}>
        <p className="mb-4">{t("result.hideText")}</p>
        <details>
          <summary className="button">{t("result.hideTitle")}</summary>
          <ActionForm action={askToHide.bind(null, t.locale, id)} className="mt-4 space-y-4">
            <TextArea name="reason" label={t("result.hideReason")} optional maxLength={500} dir="auto" />
            <TextField
              type="email"
              name="email"
              label={t("result.hideEmail")}
              hint={t("result.hideEmailHint")}
              optional
              maxLength={254}
              autoComplete="email"
              dir="ltr"
            />
            <Submit>{t("result.hideSend")}</Submit>
          </ActionForm>
        </details>
      </Section>
    </Page>
  );
}

/** "This is me", or what already happened with this result. */
async function Claim({ result, status, signedIn }: { result: Result; status: string | null; signedIn: boolean }) {
  const t = await getTranslate();
  if (status === "rejected") return <p>{t("result.rejected")}</p>;
  if (status !== null) {
    return (
      <>
        <p role="status" className={`mb-3 font-semibold ${status === "approved" ? "text-good" : ""}`}>
          {t(status === "approved" ? "result.mine" : "result.waiting")}
        </p>
        <ActionForm action={takeBackClaim.bind(null, t.locale, result.id)}>
          <Submit>{t("result.takeBack")}</Submit>
        </ActionForm>
      </>
    );
  }
  if (result.claim_status !== null) {
    return (
      <>
        <p>{t("result.taken")}</p>
        {result.runner_handle && (
          <AppLink href={`/r/${result.runner_handle}`} className="link link-row">
            {t("results.seeProfile")}
          </AppLink>
        )}
      </>
    );
  }
  return (
    <>
      {signedIn ? (
        <ActionForm action={claimResult.bind(null, t.locale, result.id)}>
          <Submit look="main" className="w-full">
            {t("result.thisIsMe")}
          </Submit>
        </ActionForm>
      ) : (
        <AppLink href={`/sign-in?next=${encodeURIComponent(`/results/${result.id}`)}`} className="button button-main w-full">
          {t("result.thisIsMe")}
        </AppLink>
      )}
      <p className="mt-2 text-sm text-soft">{t("result.thisIsMeNote")}</p>
    </>
  );
}

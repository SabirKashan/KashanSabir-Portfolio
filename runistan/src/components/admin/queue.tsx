import type { ReactNode } from "react";
import { ActionForm } from "@/components/action-form";
import { Submit } from "@/components/fields";
import { AppLink } from "@/components/link";
import { Section } from "@/components/page";
import { Empty, Name } from "@/components/text";
import { getTranslate } from "@/i18n/server";
import { formatDay } from "@/lib/format";
import type { FormAction } from "@/lib/forms";
import { officialSeconds } from "@/lib/results/best-times";
import { formatDuration } from "@/lib/results/duration";
import { dayOf } from "@/lib/time";

interface Item {
  id: string;
  created_at: string;
}

/** Things that wait for the admin, and the last ones that were decided, in case one was a mistake. */
export async function Queue<T extends Item>({ waiting, decided, children }: { waiting: T[]; decided: T[]; children: (item: T) => ReactNode }) {
  const t = await getTranslate();
  const list = (items: T[]) => (
    <ul className="space-y-4">
      {items.map((item) => (
        <li key={item.id} className="rounded-card border border-line bg-card p-4">
          <p className="text-sm text-soft">{formatDay(t, dayOf(new Date(item.created_at)), "plain")}</p>
          {children(item)}
        </li>
      ))}
    </ul>
  );
  return (
    <>
      {waiting.length > 0 ? list(waiting) : <Empty>{t("admin.nothingWaiting")}</Empty>}
      {decided.length > 0 && <Section title={t("admin.decided")}>{list(decided)}</Section>}
    </>
  );
}

/** Two buttons while something waits, and one button to change a decision. */
export async function Decision({ status, approve, reject }: { status: string; approve: FormAction; reject: FormAction }) {
  const t = await getTranslate();
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      {status === "approved" && <span className="tag">{t("admin.approved")}</span>}
      {status === "rejected" && <span className="tag">{t("admin.rejected")}</span>}
      {status !== "approved" && (
        <ActionForm action={approve}>
          <Submit>{t(status === "pending" ? "admin.approve" : "admin.redo")}</Submit>
        </ActionForm>
      )}
      {status !== "rejected" && (
        <ActionForm action={reject}>
          <Submit look="bad">{t(status === "pending" ? "admin.reject" : "admin.undo")}</Submit>
        </ActionForm>
      )}
    </div>
  );
}

/** Who asked. The name is a link when other people can see the page too. */
export async function AskedBy({ person }: { person: { handle: string; display_name: string | null; is_public: boolean } }) {
  const t = await getTranslate();
  const name = person.display_name ?? t("profile.noName");
  return (
    <p>
      {t("admin.askedBy")} {person.is_public ? <AppLink href={`/r/${person.handle}`} className="link link-row"><Name>{name}</Name></AppLink> : <span className="font-semibold"><Name>{name}</Name></span>}{" "}
      <span className="inline-block text-soft">
        <Name>{person.handle}</Name>
      </span>
    </p>
  );
}

interface ShownResult {
  id: string;
  name: string;
  bib: string;
  chip_seconds: number | null;
  gun_seconds: number | null;
  overall_rank: number | null;
  hidden: boolean;
  race: { name: string; race_date: string };
  distance: { label: string };
}

/** One result in a list for the admin. */
export async function ResultLine({ result }: { result: ShownResult }) {
  const t = await getTranslate();
  return (
    <>
      <p className="flex items-center justify-between gap-4 text-lg font-semibold">
        <span className="min-w-0 [overflow-wrap:anywhere]">
          {result.hidden ? (
            <Name>{result.name}</Name>
          ) : (
            <AppLink href={`/results/${result.id}`} className="link link-row">
              <Name>{result.name}</Name>
            </AppLink>
          )}
        </span>
        <span>{formatDuration(officialSeconds(result)!)}</span>
      </p>
      <p>
        <Name>{result.race.name}</Name>
      </p>
      <ul className="dots text-soft">
        <li>{t.data(result.distance.label)}</li>
        <li>{t("results.bib", { bib: result.bib })}</li>
        {result.overall_rank !== null && <li>{t("results.rank", { rank: result.overall_rank })}</li>}
        {result.hidden && <li className="font-semibold text-ink">{t("admin.hidden")}</li>}
      </ul>
    </>
  );
}

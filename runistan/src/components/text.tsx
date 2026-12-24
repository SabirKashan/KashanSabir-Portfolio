import type { ReactNode } from "react";
import { getLocale } from "@/i18n/server";

const isUrdu = (text: string) => /[\u0600-\u06ff]/.test(text);

/**
 * A name or another text from the database. It keeps its own direction and font on a page in the
 * other language.
 */
export async function Name({ children }: { children: string }) {
  const locale = await getLocale();
  if (locale === "en" && isUrdu(children)) return <bdi lang="ur">{children}</bdi>;
  if (locale === "ur" && !isUrdu(children) && /[a-z]/i.test(children)) return <bdi lang="en">{children}</bdi>;
  return children;
}

/** Something that a person wrote, such as a review or a note. It keeps its own lines and language. */
export function Words({ children, className = "" }: { children: string; className?: string }) {
  return (
    <p lang={isUrdu(children) ? "ur" : "en"} dir="auto" className={`whitespace-pre-line [overflow-wrap:anywhere] ${className}`}>
      {children}
    </p>
  );
}

/**
 * "5:30 PM" with a large 5:30 and a small PM. In Urdu the small words stand on both sides. "struck"
 * draws a line through the number.
 */
export function Big({ text, number, struck = false }: { text: string; number: string; struck?: boolean }) {
  const at = text.indexOf(number);
  const before = text.slice(0, at);
  const after = text.slice(at + number.length);
  return (
    <>
      {before && <span className="bib-unit">{before}</span>}
      {struck ? <s className="bib-struck">{number}</s> : number}
      {after && <span className="bib-unit">{after}</span>}
    </>
  );
}

/** Facts about one thing: a word on the left and its value on the right. */
export function Facts({ children }: { children: ReactNode }) {
  return <dl className="divide-y divide-line border-y border-line">{children}</dl>;
}

export function Fact({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5rem_1fr] gap-3 py-2.5">
      <dt className="text-soft">{term}</dt>
      <dd className="min-w-0 [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

/** Says honestly that there is nothing to show, and what to do next. */
export function Empty({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="rounded-card border-2 border-dashed border-line px-5 py-6">
      <p className="max-w-prose">{children}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

const tones = {
  plain: "border-ink bg-card",
  good: "border-good bg-card",
  bad: "border-bad bg-bad text-card",
};

/** A message that nobody should miss. */
export function Notice({ tone = "plain", title, children }: { tone?: keyof typeof tones; title?: ReactNode; children?: ReactNode }) {
  return (
    <div className={`rounded-card border-2 px-5 py-4 ${tones[tone]}`}>
      {title && <p className="font-number text-2xl leading-tight font-bold rtl:leading-loose">{title}</p>}
      {children && <div className={title ? "mt-1" : "font-semibold"}>{children}</div>}
    </div>
  );
}

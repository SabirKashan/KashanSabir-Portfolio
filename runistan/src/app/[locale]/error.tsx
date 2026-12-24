"use client";

import { useErrorTexts } from "@/components/error-texts";

/** Shown when a page fails, for example while the database is down. */
export default function ErrorPage({ retry }: { retry: () => void }) {
  const texts = useErrorTexts();
  return (
    <main id="main" className="mx-auto max-w-xl px-4 py-12">
      <h1 className="text-4xl">{texts?.title}</h1>
      <p className="mt-2 mb-5">{texts?.text}</p>
      <button type="button" onClick={retry} className="button button-main">
        {texts?.again}
      </button>
    </main>
  );
}

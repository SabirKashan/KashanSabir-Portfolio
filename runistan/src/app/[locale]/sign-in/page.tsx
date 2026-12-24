import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { Submit, TextField } from "@/components/fields";
import { Page, PageTitle } from "@/components/page";
import { Notice } from "@/components/text";
import { env } from "@/config/env";
import { localePath } from "@/i18n/config";
import { getTranslate } from "@/i18n/server";
import { emailLink, googleSignIn } from "@/lib/actions/account";
import { getUser } from "@/lib/auth";
import { safePath } from "@/lib/links";
import { pageMetadata } from "@/lib/metadata";
import { one, pathWith } from "@/lib/search-params";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslate();
  return pageMetadata(t, { path: "/sign-in", title: t("signIn.title"), description: t("signIn.text"), image: "home", index: false });
}

/** Asks Supabase whether the Google sign-in is set up, so the page never shows a button that fails. */
async function isGoogleOn(): Promise<boolean> {
  try {
    const response = await fetch(`${env.supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: env.supabaseKey },
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(3000),
    });
    const settings: { external?: { google?: boolean } } = await response.json();
    return settings.external?.google === true;
  } catch {
    return false;
  }
}

export default async function SignInPage({ searchParams }: PageProps<"/[locale]/sign-in">) {
  const [t, params, user] = await Promise.all([getTranslate(), searchParams, getUser()]);
  const next = safePath(one(params.next), "/me");
  if (user) redirect(localePath(t.locale, next));

  return (
    <Page nav="me" path={pathWith("/sign-in", { next: params.next ? next : null })}>
      <PageTitle note={t("signIn.text")}>{t("signIn.title")}</PageTitle>
      {params.problem && (
        <div className="mb-5" role="alert">
          <Notice tone="bad">{t("signIn.badLink")}</Notice>
        </div>
      )}
      {params.deleted && (
        <div className="mb-5" role="status">
          <Notice tone="good">{t("settings.deleted")}</Notice>
        </div>
      )}

      {(await isGoogleOn()) && (
        <>
          <ActionForm action={googleSignIn.bind(null, t.locale, next)}>
            <Submit className="w-full">{t("signIn.google")}</Submit>
          </ActionForm>
          <p className="my-4 text-center text-soft">{t("signIn.or")}</p>
        </>
      )}
      <ActionForm action={emailLink.bind(null, t.locale, next)} className="space-y-4">
        <TextField type="email" name="email" label={t("signIn.email")} autoComplete="email" maxLength={254} dir="ltr" />
        <Submit look="main" className="w-full">
          {t("signIn.send")}
        </Submit>
      </ActionForm>
      <p className="mt-5 text-soft">{t("signIn.privacy")}</p>
    </Page>
  );
}

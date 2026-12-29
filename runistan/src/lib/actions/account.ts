"use server";

import { redirect } from "next/navigation";
import { site } from "@/config/site";
import { defaultLocale, isLocale, localePath, type Locale } from "@/i18n/config";
import { readForm } from "@/lib/form-reader";
import { readOptionalPlace } from "@/lib/place-form";
import type { FormState } from "@/lib/forms";
import { safePath } from "@/lib/links";
import { getDb } from "@/lib/supabase/server";
import { done, explain, failed, forAnyone, forUser } from "./shared";

const pathFor = (locale: unknown, path: string) => localePath(isLocale(locale) ? locale : defaultLocale, path);

/** Where Supabase sends someone back to after the email link or the Google page. */
const callback = (locale: unknown, next: string) =>
  `${site.url}/auth/callback?next=${encodeURIComponent(pathFor(locale, safePath(next, "/me")))}`;

export async function emailLink(locale: Locale, next: string, _: FormState, data: FormData): Promise<FormState> {
  return forAnyone(locale, async ({ t, db }) => {
    const email = readForm(t, data).email("email", t("signIn.email"));
    if (!email) return failed(t("form.error.email"));

    const { error } = await db.auth.signInWithOtp({ email, options: { emailRedirectTo: callback(locale, next) } });
    if (!error) return done(`${t("signIn.sentTitle")}. ${t("signIn.sentText", { email })}`);
    if (error.status === 429) return failed(t("signIn.tooMany"));
    if (error.code === "email_address_invalid" || error.code === "validation_failed") return failed(t("form.error.email"));
    console.error("Could not send a sign-in link:", error.message);
    return failed(t("form.error.generic"));
  });
}

export async function googleSignIn(locale: Locale, next: string): Promise<FormState> {
  return forAnyone(locale, async ({ t, db }) => {
    const { data, error } = await db.auth.signInWithOAuth({ provider: "google", options: { redirectTo: callback(locale, next) } });
    if (!error && data.url) redirect(data.url);
    console.error("Could not start the Google sign-in:", error?.message);
    return failed(t("form.error.generic"));
  });
}

export async function signOut(locale: Locale): Promise<void> {
  await (await getDb()).auth.signOut({ scope: "local" });
  redirect(pathFor(locale, "/"));
}

export async function saveSettings(locale: Locale, next: string | null, _: FormState, data: FormData): Promise<FormState> {
  const state = await forUser(locale, async ({ t, db, user }) => {
    const form = readForm(t, data);
    const adult = data.get("adult");
    const { error } = await db
      .from("profiles")
      .update({
        display_name: form.needed("name", t("settings.name"), 60).replace(/\s+/g, " "),
        handle: form.needed("handle", t("settings.handle"), 60).toLowerCase().replace(/\s+/g, "-"),
        city_id: await readOptionalPlace(t, data, t("place.town")),
        club_id: form.text("club", t("settings.club"), 36),
        // Only "yes" or "no" is stored, never an age or a date of birth.
        is_adult: adult === "yes" ? true : adult === "no" ? false : null,
        is_public: data.get("visibility") === "everyone",
      })
      .eq("user_id", user.id);
    return error ? explain(t, error) : done(t("settings.saved"));
  });
  // After the very first sign-in, go on to the page where the person came from.
  if (state?.ok && next) redirect(safePath(next));
  return state;
}

export async function deleteAccount(locale: Locale, _: FormState, data: FormData): Promise<FormState> {
  const state = await forUser(locale, async ({ t, db }) => {
    if (!readForm(t, data).ticked("sure")) return failed(t("form.error.confirm"));
    const { error } = await db.rpc("delete_my_account");
    if (error) return explain(t, error);
    // The account is gone, so this only removes the cookies.
    await db.auth.signOut({ scope: "local" });
    return done(t("settings.deleted"));
  });
  if (state?.ok) redirect(pathFor(locale, "/sign-in?deleted=1"));
  return state;
}

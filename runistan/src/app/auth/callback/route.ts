import type { NextRequest } from "next/server";
import { redirect } from "next/navigation";
import { localePath, splitLocale } from "@/i18n/config";
import { getMyProfile } from "@/lib/auth";
import { safePath } from "@/lib/links";
import { getDb } from "@/lib/supabase/server";

/** People land here from the link in the email, or from the Google page. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const next = safePath(params.get("next"), "/me");
  const { locale, path } = splitLocale(next);

  if (!(await signIn(params.get("code"), params.get("token_hash")))) {
    redirect(localePath(locale, `/sign-in?problem=link&next=${encodeURIComponent(path)}`));
  }
  // A new account has no name yet. The settings page asks for it first and then goes on to "next".
  const profile = await getMyProfile();
  redirect(profile?.display_name ? next : localePath(locale, `/settings?next=${encodeURIComponent(next)}`));
}

async function signIn(code: string | null, token: string | null): Promise<boolean> {
  const db = await getDb();
  if (token) return !(await db.auth.verifyOtp({ type: "email", token_hash: token })).error;
  if (code) return !(await db.auth.exchangeCodeForSession(code)).error;
  return false;
}

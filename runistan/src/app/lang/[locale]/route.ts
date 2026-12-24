import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { site } from "@/config/site";
import { isLocale, localeCookie, localePath } from "@/i18n/config";
import { safePath } from "@/lib/links";

/** The language switch. It remembers the choice and goes back to the same page in that language. */
export async function GET(request: Request, { params }: RouteContext<"/lang/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  (await cookies()).set(localeCookie, locale, {
    httpOnly: true,
    sameSite: "lax",
    secure: site.url.startsWith("https:"),
    maxAge: 365 * 24 * 60 * 60,
    path: "/",
  });
  redirect(localePath(locale, safePath(new URL(request.url).searchParams.get("next"))));
}

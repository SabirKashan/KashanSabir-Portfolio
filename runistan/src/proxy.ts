import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale, localeCookie } from "@/i18n/config";
import { renewSession } from "@/lib/supabase/session";

/**
 * Runs before every page. English pages have no prefix in the address, so /races is answered by
 * app/[locale]/races with "en". Urdu pages live under /ur.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const prefix = pathname.split("/")[1];

  // A preview image is the same for everyone and can stay in a cache. Without cookies it can only show
  // what a visitor sees who is not signed in.
  if (prefix === "og") {
    const headers = new Headers(request.headers);
    headers.delete("cookie");
    return NextResponse.next({ request: { headers } });
  }

  // One address for each page: /en/races is the same as /races.
  if (prefix === defaultLocale) {
    return NextResponse.redirect(new URL((pathname.slice(3) || "/") + search, request.url), 308);
  }

  // Someone who chose Urdu before stays in Urdu, also when a friend sends an English link.
  const isPageView = request.method === "GET" || request.method === "HEAD";
  if (prefix !== "ur" && isPageView && request.cookies.get(localeCookie)?.value === "ur") {
    return NextResponse.redirect(new URL(`/ur${pathname === "/" ? "" : pathname}${search}`, request.url));
  }

  const finish = await renewSession(request);
  const forward = { request: { headers: request.headers } };
  if (prefix === "ur") return finish(NextResponse.next(forward));

  const url = request.nextUrl.clone();
  url.pathname = `/${defaultLocale}${pathname === "/" ? "" : pathname}`;
  return finish(NextResponse.rewrite(url, forward));
}

export const config = {
  // Pages and their preview images. Files, sign-in answers and downloads have no language in their address.
  matcher: ["/((?!_next/|share/|qr/|medal/|logo/|screenshot/|auth/|lang/|calendar/|my-data|.*\\.[\\w]+$).*)"],
};

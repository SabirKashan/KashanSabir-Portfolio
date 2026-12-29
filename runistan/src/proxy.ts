import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale, localeCookie } from "@/i18n/config";
import { isSessionCookie } from "@/lib/supabase/session-cookie";
import { hasReadyPage } from "@/lib/visitor-pages";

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

  const locale = prefix === "ur" ? "ur" : defaultLocale;
  const path = (prefix === "ur" ? pathname.slice(3) : pathname) || "/";
  const inside = (folder: string) => {
    const url = request.nextUrl.clone();
    url.pathname = `/${locale}${folder}${path === "/" ? "" : path}`;
    return url;
  };
  // The ready-made pages have no address of their own.
  if (path === "/visitor" || path.startsWith("/visitor/")) return NextResponse.rewrite(inside("/unknown"));

  // Without a session everyone gets the same page, so most visits need no work at all.
  if (!request.cookies.getAll().some(({ name }) => isSessionCookie(name))) {
    const ready = isPageView && process.env.PAGE_CACHE !== "off" && hasReadyPage(path, request.nextUrl.searchParams);
    return NextResponse.rewrite(inside(ready ? "/visitor" : ""));
  }

  // Only people with an account need this code, so visitors never wait for it.
  const { renewSession } = await import("@/lib/supabase/session");
  const finish = await renewSession(request);
  return finish(NextResponse.rewrite(inside(""), { request: { headers: request.headers } }));
}

export const config = {
  // Pages and their preview images. Files, sign-in answers and downloads have no language in their address.
  matcher: ["/((?!_next/|share/|qr/|medal/|logo/|screenshot/|auth/|lang/|calendar/|my-data|.*\\.[\\w]+$).*)"],
};

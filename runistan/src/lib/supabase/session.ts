import { createServerClient } from "@supabase/ssr";
import type { NextRequest, NextResponse } from "next/server";
import { env } from "@/config/env";

/** Supabase keeps the session in cookies with this kind of name. Visitors without an account have none. */
export const isSessionCookie = (name: string) => /^sb-.+-auth-token/.test(name);

/**
 * Renews a session that is about to end. A page cannot set cookies while it renders, so this has to
 * happen before it. The new cookies go into the request, for the page, and into the response.
 */
export async function renewSession(request: NextRequest): Promise<(response: NextResponse) => NextResponse> {
  if (!request.cookies.getAll().some(({ name }) => isSessionCookie(name))) return (response) => response;

  const changes: ((response: NextResponse) => void)[] = [];
  const supabase = createServerClient(env.supabaseUrl, env.supabaseKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookies, headers) {
        for (const { name, value, options } of cookies) {
          request.cookies.set(name, value);
          changes.push((response) => response.cookies.set(name, value, options));
        }
        for (const [name, value] of Object.entries(headers)) {
          changes.push((response) => response.headers.set(name, value));
        }
      },
    },
  });

  try {
    await supabase.auth.getClaims();
  } catch (error) {
    // The sign-in service is down. The page still loads, and shows what a visitor can see.
    console.error("Could not renew a session:", error instanceof Error ? error.message : error);
  }
  return (response) => {
    for (const change of changes) change(response);
    return response;
  };
}

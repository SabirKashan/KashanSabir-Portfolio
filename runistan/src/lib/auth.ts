import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { localePath } from "@/i18n/config";
import { getLocale } from "@/i18n/server";
import { firstRow } from "./data/query";
import { isSessionCookie } from "./supabase/session-cookie";
import { getDb } from "./supabase/server";

export interface User {
  id: string;
  email: string | null;
  /** The name from the Google account, when there is one. It is only used to fill in the settings form. */
  googleName: string | null;
}

/** The person who is signed in, or null. The token is checked, not only read. */
export const getUser = cache(async (): Promise<User | null> => {
  const store = await cookies();
  if (!store.getAll().some(({ name }) => isSessionCookie(name))) return null;
  const db = await getDb();
  const { data } = await db.auth.getClaims();
  if (!data?.claims.sub) return null;
  const name: unknown = data.claims.user_metadata?.full_name ?? data.claims.user_metadata?.name;
  return {
    id: data.claims.sub,
    email: data.claims.email ?? null,
    googleName: typeof name === "string" && name.trim() ? name.trim().slice(0, 60) : null,
  };
});

export const getMyProfile = cache(async () => {
  const user = await getUser();
  if (!user) return null;
  const db = await getDb();
  return firstRow(
    db
      .from("profiles")
      .select("user_id, handle, display_name, city_id, club_id, role, is_adult, is_public")
      .eq("user_id", user.id),
  );
});

/** For a page that needs an account. Someone who is not signed in comes back here after signing in. */
export async function requireUser(path: string): Promise<User> {
  const user = await getUser();
  if (!user) redirect(localePath(await getLocale(), `/sign-in?next=${encodeURIComponent(path)}`));
  return user;
}

/** Admin pages do not exist for anyone else. */
export async function requireAdmin(): Promise<User> {
  const user = await getUser();
  const profile = await getMyProfile();
  if (!user || profile?.role !== "admin") notFound();
  return user;
}

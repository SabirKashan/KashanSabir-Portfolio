import "server-only";
import { revalidatePath, unstable_cache, updateTag } from "next/cache";
import { cache } from "react";
import { env } from "@/config/env";
import { getPublicDb } from "@/lib/supabase/server";

type PublicDb = ReturnType<typeof getPublicDb>;

const tag = "public";
const keepSeconds = 600;

/**
 * Something that is the same for everyone, such as the list of races. It is read from the database once
 * and then shared by all visitors, until someone changes it in the app. After a change straight in the
 * database it takes up to ten minutes. Never use it for something that depends on who is asking.
 */
export function shared<Args extends string[], T>(name: string, read: (db: PublicDb, ...args: Args) => Promise<T>) {
  const load = (...args: Args) => read(getPublicDb(), ...args);
  // Another version of the app can expect other columns, so each one keeps its own answers.
  const kept = unstable_cache(load, [name, process.env.VERCEL_DEPLOYMENT_ID ?? ""], { tags: [tag], revalidate: keepSeconds });
  return cache((...args: Args): Promise<T> => (env.keepPages ? kept(...args) : load(...args)));
}

/**
 * Throws away everything that visitors share: the data above and the ready-made pages in
 * app/[locale]/visitor. Every action that can change a public page calls it.
 */
export function forgetShared() {
  updateTag(tag);
  revalidatePath("/[locale]/visitor", "layout");
}

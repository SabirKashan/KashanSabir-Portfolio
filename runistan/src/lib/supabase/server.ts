import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { env } from "@/config/env";
import type { Database } from "./database.types";

/**
 * The database client for one request. It always acts as the visitor, so row level security applies to
 * everything the app does. There is no secret key in this app.
 */
export const getDb = cache(async () => {
  const store = await cookies();
  return createServerClient<Database>(env.supabaseUrl, env.supabaseKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // A page cannot set cookies while it renders. src/proxy.ts has already renewed the session.
        }
      },
    },
  });
});

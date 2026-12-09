import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabaseConfig } from "./config";

/**
 * Server Supabase client backed by the request cookie store.
 *
 * Always use `auth.getUser()` (never a raw cookie or `getSession()` alone) to
 * decide whether a request is authenticated. The session cookie is only a
 * transport; Supabase verifies the token with the Auth server.
 */
export async function createServerSupabaseClient() {
  const config = getSupabaseConfig();
  if (!config) return null;

  const cookieStore = await cookies();

  return createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components cannot write cookies. The proxy refreshes the
          // session cookie before the page renders; Route Handlers and Server
          // Actions can still write here.
        }
      },
    },
  });
}

import "server-only";

import { cache } from "react";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getSupabaseConfig } from "@/lib/supabase/config";

/**
 * Authentication integration point.
 *
 * Supabase Auth is the source of truth. A request is authenticated only after
 * the Supabase server client has verified the session with `auth.getUser()`.
 * Reading a cookie, trusting a client-provided user id or checking
 * `getSession()` without verification is never enough.
 *
 * Only an absent session is a guest. Failures must not downgrade access.
 */

export type SessionProvider = "guest" | "supabase" | "unavailable";

export type SessionUser = {
  /** Stable authenticated user id, or null for guests. */
  id: string | null;
  provider: SessionProvider;
  email: string | null;
  displayName: string | null;
  emailVerified: boolean;
};

export function guestSession(): SessionUser {
  return {
    id: null,
    provider: "guest",
    email: null,
    displayName: null,
    emailVerified: false,
  };
}

// With no session getUser() can return locally without contacting Auth.
// Verify the configured public credential before issuing production guest
// access, even when the separate server credential still works.
export async function guestAuthAvailable() {
  if (process.env.NODE_ENV !== "production") return true;
  const config = getSupabaseConfig();
  if (!config) return false;
  try {
    const response = await fetch(`${config.url}/auth/v1/settings`, {
      headers: { apikey: config.anonKey }, redirect: "error",
      cache: "no-store", signal: AbortSignal.timeout(4000),
    });
    return response.ok && typeof (await response.json()).disable_signup === "boolean";
  } catch {
    return false;
  }
}

function readDisplayName(metadata: Record<string, unknown> | undefined) {
  const candidate = metadata?.full_name;
  if (typeof candidate !== "string") return null;
  const trimmed = candidate.trim();
  return trimmed.length > 0 ? trimmed.slice(0, 40) : null;
}

/**
 * Verified current user for the request.
 *
 * Wrapped in React `cache()` so multiple server components in one render do not
 * trigger duplicate Auth calls.
 */
export const getCurrentUser = cache(async (): Promise<SessionUser> => {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return guestSession();

  const { data, error } = await supabase.auth.getUser();
  if (error?.name === "AuthSessionMissingError") return guestSession();
  if (error || !data.user || data.user.is_anonymous) {
    return { ...guestSession(), provider: "unavailable" };
  }

  const user = data.user;

  return {
    id: user.id,
    provider: "supabase",
    email: user.email ?? null,
    displayName: readDisplayName(user.user_metadata),
    emailVerified: Boolean(user.email_confirmed_at ?? user.confirmed_at),
  };
});

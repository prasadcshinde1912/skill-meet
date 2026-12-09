import "server-only";

import { cache } from "react";
import { createServerSupabaseClient } from "@/lib/supabase/server";

/**
 * Authentication integration point.
 *
 * Supabase Auth is the source of truth. A request is authenticated only after
 * the Supabase server client has verified the session with `auth.getUser()`.
 * Reading a cookie, trusting a client-provided user id or checking
 * `getSession()` without verification is never enough.
 *
 * When Supabase is not configured, the app explicitly falls back to guest
 * access instead of pretending an account system exists.
 */

export type SessionProvider = "guest" | "supabase";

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
  if (error || !data.user) return guestSession();

  const user = data.user;

  return {
    id: user.id,
    provider: "supabase",
    email: user.email ?? null,
    displayName: readDisplayName(user.user_metadata),
    emailVerified: Boolean(user.email_confirmed_at ?? user.confirmed_at),
  };
});

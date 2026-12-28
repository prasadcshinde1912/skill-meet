import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "./config";

export function isLocalDemo() {
  return process.env.NODE_ENV === "development" &&
    process.env.MEET_LOCAL_DEMO === "true" &&
    !process.env.NEXT_PUBLIC_SUPABASE_URL && !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
}

export function isMeetingStoreConfigured() {
  return /^sb_secret_[\w-]{20,}$/.test(process.env.SUPABASE_SECRET_KEY ?? "");
}

export function meetingSecret() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key || !isMeetingStoreConfigured()) {
    throw new Error("Meeting storage unavailable");
  }
  return key;
}

// No cookie adapter, user session, or forwarded request headers. This key
// bypasses RLS; only call from the meeting DAL after validating inputs.
export function meetingStore() {
  const config = getSupabaseConfig();
  if (!config) throw new Error("Meeting storage unavailable");
  return createClient(config.url, meetingSecret(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: (url, init) => fetch(url, { ...init, cache: "no-store", redirect: "error" }),
    },
  });
}

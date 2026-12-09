"use client";

import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseConfig } from "./config";

type BrowserSupabaseClient = ReturnType<typeof createBrowserClient>;

let browserClient: BrowserSupabaseClient | null = null;

/**
 * Browser Supabase client for sign-in, sign-up, password reset and account
 * updates. The session is stored in cookies by @supabase/ssr so the server can
 * verify it with `auth.getUser()` on every protected request.
 */
export function getBrowserSupabaseClient(): BrowserSupabaseClient | null {
  const config = getSupabaseConfig();
  if (!config) return null;

  if (!browserClient) {
    browserClient = createBrowserClient(config.url, config.anonKey);
  }

  return browserClient;
}

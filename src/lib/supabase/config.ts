/**
 * Public Supabase configuration.
 *
 * Only the project URL and the publishable/anon key belong in the browser.
 * Privileged meeting storage uses a separate server-only client.
 *
 * This module is safe to import from client components. It never reads
 * server-only secrets.
 */

const PLACEHOLDER_VALUES = new Set([
  "your-supabase-url",
  "your-supabase-anon-key",
  "your-anon-key",
  "your-project-url",
  "your-project.supabase.co",
  "replace-with-your-supabase-url",
  "replace-with-your-supabase-anon-key",
  "changeme",
  "change-me",
  "placeholder",
  "example",
]);

const PLACEHOLDER_HOSTS = new Set([
  "your-project.supabase.co",
  "your-supabase-project.supabase.co",
]);

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

export type SupabasePublicConfig = {
  url: string;
  anonKey: string;
};

function isPlaceholder(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  return (
    PLACEHOLDER_VALUES.has(normalized) ||
    normalized.startsWith("your-") ||
    normalized.startsWith("replace-with-") ||
    /^x{4,}$/.test(normalized)
  );
}

function hasUnsafeCharacters(value: string): boolean {
  return /[\s\u0000-\u001f\u007f]/.test(value);
}

// Shape check only. Supabase verifies credentials; never use decoded claims
// from an unverified token for authorization.
export function isPublicKey(key: string) {
  if (/^sb_publishable_[\w-]{20,}$/.test(key)) return true;
  if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(key)) return false;
  try {
    return JSON.parse(atob(key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).role === "anon";
  } catch {
    return false;
  }
}

/**
 * Returns the validated public Supabase config, or null when it is missing,
 * still a placeholder, or malformed. Callers must show a setup state instead
 * of pretending authentication works.
 */
export function getSupabaseConfig(): SupabasePublicConfig | null {
  // Access these statically so Next.js inlines them into the browser bundle.
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "";

  if (!rawUrl || !anonKey) return null;
  if (isPlaceholder(rawUrl) || isPlaceholder(anonKey)) return null;
  if (hasUnsafeCharacters(anonKey) || !isPublicKey(anonKey)) return null;

  try {
    const parsed = new URL(rawUrl);
    if (parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== "/") return null;
    if (process.env.NODE_ENV === "production" && parsed.protocol !== "https:") return null;
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    if (parsed.protocol === "http:" && !LOCAL_HOSTS.has(parsed.hostname)) {
      return null;
    }
    if (PLACEHOLDER_HOSTS.has(parsed.hostname.toLowerCase())) return null;

    return {
      url: parsed.origin,
      anonKey,
    };
  } catch {
    return null;
  }
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

/** Environment variable names that are absent or blank. Values are never returned. */
export function getMissingSupabaseEnv(): string[] {
  const missing: string[] = [];
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()) {
    missing.push("NEXT_PUBLIC_SUPABASE_URL");
  }
  if (!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()) {
    missing.push("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  }
  return missing;
}

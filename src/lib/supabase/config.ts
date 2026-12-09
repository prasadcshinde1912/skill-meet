/**
 * Public Supabase configuration.
 *
 * Only the project URL and the publishable/anon key belong in the browser.
 * The service-role key is intentionally NOT part of this project: every
 * database read/write uses the signed-in user's session and row-level
 * security, and every authentication decision is verified on the server.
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
  if (hasUnsafeCharacters(anonKey) || anonKey.length < 20) return null;

  try {
    const parsed = new URL(rawUrl);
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

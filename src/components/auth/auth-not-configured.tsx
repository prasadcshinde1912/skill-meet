import { Alert } from "@/components/ui/alert";
import { getMissingSupabaseEnv } from "@/lib/supabase/config";
import { AuthCard } from "./auth-card";

export function AuthNotConfigured() {
  const missing = getMissingSupabaseEnv();

  return (
    <AuthCard
      eyebrow="Setup required"
      title="Authentication isn't connected yet"
      description="The account pages are ready, but this instance has no Supabase credentials. Accounts and meeting history stay disabled until the server is configured."
    >
      <Alert tone="warning" title="Manual setup required">
        Add <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
        <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> to{" "}
        <code>.env.local</code>, then restart the app.
      </Alert>

      {missing.length > 0 ? (
        <p className="mt-4 text-xs text-ink-500">
          Missing environment variables:{" "}
          <span className="font-mono text-ink-700">{missing.join(", ")}</span>
        </p>
      ) : null}

      <p className="mt-4 text-xs leading-relaxed text-ink-500">
        Live rooms also require server credentials, all five migrations and
        a configured auth callback. Follow MEETING_SECURITY.md before opening access.
      </p>
    </AuthCard>
  );
}

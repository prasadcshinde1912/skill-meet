import { Alert } from "@/components/ui/alert";
import { getMissingSupabaseEnv } from "@/lib/supabase/config";
import { AuthCard } from "./auth-card";

const README_URL =
  "https://github.com/prasadcshinde1912/SkiillSwaps-Meet#4-configure-supabase-auth";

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

      <div className="mt-5 rounded-xl border border-ink-950/10 bg-ink-950 p-4 text-cream-100 shadow-card">
        <pre className="overflow-x-auto text-[12px] leading-6">
          <code>
            <span className="text-cream-500"># 1. add public Supabase keys</span>
            {"\n"}NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
            {"\n"}NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
            {"\n\n"}
            <span className="text-cream-500">
              # 2. apply the included SQL migration
            </span>
            {"\n"}supabase/migrations/20261207000000_auth_and_meetings.sql
            {"\n\n"}
            <span className="text-cream-500">
              # 3. add /auth/callback to Supabase redirect URLs
            </span>
            {"\n"}npm run dev
          </code>
        </pre>
      </div>

      <p className="mt-4 text-xs leading-relaxed text-ink-500">
        Guest access to open meetings still works. No service-role key is needed
        for authentication or meeting history. See the{" "}
        <a
          href={README_URL}
          target="_blank"
          rel="noreferrer noopener"
          className="font-semibold text-ink-700 underline underline-offset-2"
        >
          authentication setup guide
        </a>
        .
      </p>
    </AuthCard>
  );
}

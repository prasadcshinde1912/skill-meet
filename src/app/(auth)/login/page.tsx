import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthNotConfigured } from "@/components/auth/auth-not-configured";
import { AuthPage } from "@/components/auth/auth-page";
import { LoginForm } from "@/components/auth/login-form";
import { safeNextPath } from "@/lib/auth/redirect";
import { getCurrentUser } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
};

type LoginPageProps = {
  searchParams: Promise<{
    next?: string | string[];
    error?: string | string[];
  }>;
};

const CALLBACK_ERRORS: Record<string, string> = {
  "link-invalid":
    "That verification or reset link is invalid or has expired. Request a new one and try again.",
  "not-configured":
    "Authentication is not configured on this server yet.",
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const next = safeNextPath(
    typeof params.next === "string" ? params.next : null,
    "/account",
  );
  const configured = isSupabaseConfigured();

  if (configured) {
    const user = await getCurrentUser();
    if (user.id) redirect(next);
  }

  const errorCode =
    typeof params.error === "string" ? params.error : undefined;
  const initialError = errorCode
    ? (CALLBACK_ERRORS[errorCode] ??
      "We couldn't complete that sign-in step. Please try again.")
    : null;

  return (
    <AuthPage>
      {configured ? (
        <LoginForm next={next} initialError={initialError} />
      ) : (
        <AuthNotConfigured />
      )}
    </AuthPage>
  );
}

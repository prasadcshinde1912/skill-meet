import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthNotConfigured } from "@/components/auth/auth-not-configured";
import { AuthPage } from "@/components/auth/auth-page";
import { SignupForm } from "@/components/auth/signup-form";
import { safeNextPath } from "@/lib/auth/redirect";
import { getCurrentUser } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Create an account",
  robots: { index: false, follow: false },
};

type SignupPageProps = {
  searchParams: Promise<{ next?: string | string[] }>;
};

export default async function SignupPage({ searchParams }: SignupPageProps) {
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

  return (
    <AuthPage>
      {configured ? <SignupForm next={next} /> : <AuthNotConfigured />}
    </AuthPage>
  );
}

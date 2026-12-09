import type { Metadata } from "next";
import { AuthNotConfigured } from "@/components/auth/auth-not-configured";
import { AuthPage } from "@/components/auth/auth-page";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Choose a new password",
  robots: { index: false, follow: false },
};

export default function ResetPasswordPage() {
  const configured = isSupabaseConfigured();

  return (
    <AuthPage>
      {configured ? <ResetPasswordForm /> : <AuthNotConfigured />}
    </AuthPage>
  );
}

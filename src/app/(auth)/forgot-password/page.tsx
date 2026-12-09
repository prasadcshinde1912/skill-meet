import type { Metadata } from "next";
import { AuthNotConfigured } from "@/components/auth/auth-not-configured";
import { AuthPage } from "@/components/auth/auth-page";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Reset your password",
  robots: { index: false, follow: false },
};

export default function ForgotPasswordPage() {
  const configured = isSupabaseConfigured();

  return (
    <AuthPage>
      {configured ? <ForgotPasswordForm /> : <AuthNotConfigured />}
    </AuthPage>
  );
}

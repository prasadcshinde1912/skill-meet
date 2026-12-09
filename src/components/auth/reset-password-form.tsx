"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldHint, FieldLabel } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import {
  PASSWORD_MIN_LENGTH,
  resetPasswordSchema,
} from "@/lib/auth/validation";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";
import { AuthCard } from "./auth-card";
import { PasswordInput } from "./password-input";

type Status = "checking" | "ready" | "invalid" | "updated";

type FieldErrors = Record<string, string[]>;

export function ResetPasswordForm() {
  const router = useRouter();
  const [status, setStatus] = React.useState<Status>("checking");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<FieldErrors>({});

  React.useEffect(() => {
    let active = true;

    async function verifyRecoverySession() {
      const supabase = getBrowserSupabaseClient();
      if (!supabase) {
        if (active) setStatus("invalid");
        return;
      }

      const { data, error: userError } = await supabase.auth.getUser();
      if (!active) return;

      if (userError || !data.user) {
        setStatus("invalid");
        return;
      }

      setStatus("ready");
    }

    void verifyRecoverySession();

    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setError(null);
    setFieldErrors({});

    const parsed = resetPasswordSchema.safeParse({
      password,
      confirmPassword,
    });

    if (!parsed.success) {
      setFieldErrors(parsed.error.flatten().fieldErrors as FieldErrors);
      return;
    }

    const supabase = getBrowserSupabaseClient();
    if (!supabase) {
      setError("Authentication is not configured on this server.");
      return;
    }

    setSubmitting(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({
        password: parsed.data.password,
      });

      if (updateError) {
        if (/rate limit|too many/i.test(updateError.message)) {
          setError("Too many attempts. Wait a moment and try again.");
        } else if (/password/i.test(updateError.message)) {
          setError("That password doesn't meet the requirements. Try a longer one.");
        } else {
          setError("We couldn't update your password. Please try again.");
        }
        return;
      }

      // Keep this session, revoke other sessions that may have been compromised.
      await supabase.auth.signOut({ scope: "others" });
      setStatus("updated");
      setPassword("");
      setConfirmPassword("");

      window.setTimeout(() => {
        router.replace("/account");
        router.refresh();
      }, 1200);
    } catch {
      setError("We couldn't reach the authentication service. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (status === "checking") {
    return (
      <AuthCard
        eyebrow="Password reset"
        title="Checking your link"
        description="Verifying the secure reset session with the server."
      >
        <div className="flex items-center gap-3 rounded-xl border border-ink-950/10 bg-white/50 px-4 py-4 text-sm text-ink-600">
          <Spinner className="size-4 text-brass-600" label="Verifying reset link" />
          This only takes a moment.
        </div>
      </AuthCard>
    );
  }

  if (status === "invalid") {
    return (
      <AuthCard
        eyebrow="Password reset"
        title="This link is invalid or expired"
        description="Reset links are single-use and expire quickly. Request a fresh one to continue."
        footer={
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 font-semibold text-ink-900 underline underline-offset-2"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            Back to sign in
          </Link>
        }
      >
        <Link
          href="/forgot-password"
          className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-ink-950 px-5 text-sm font-medium text-cream-50 transition-colors hover:bg-ink-800"
        >
          Request a new reset link
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </AuthCard>
    );
  }

  if (status === "updated") {
    return (
      <AuthCard
        eyebrow="Password reset"
        title="Password updated"
        description="Your password has been changed and other sessions were signed out."
      >
        <Alert tone="success" title="You're all set">
          Taking you to your account…
        </Alert>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      eyebrow="Password reset"
      title="Choose a new password"
      description="Use a strong password you don't reuse on other sites."
      footer={
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 font-semibold text-ink-900 underline underline-offset-2"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back to sign in
        </Link>
      }
    >
      {error ? (
        <Alert tone="error" className="mb-4">
          {error}
        </Alert>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <FieldLabel htmlFor="reset-password">New password</FieldLabel>
          <PasswordInput
            id="reset-password"
            name="password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              setFieldErrors({});
            }}
            placeholder={`At least ${PASSWORD_MIN_LENGTH} characters`}
            autoComplete="new-password"
            maxLength={72}
            disabled={submitting}
            aria-invalid={Boolean(fieldErrors.password)}
            aria-describedby={
              fieldErrors.password ? "reset-password-error" : undefined
            }
          />
          <FieldError
            id="reset-password-error"
            messages={fieldErrors.password}
          />
          <FieldHint>
            Use at least {PASSWORD_MIN_LENGTH} characters with a letter and a
            number.
          </FieldHint>
        </div>

        <div>
          <FieldLabel htmlFor="reset-confirm-password">
            Confirm new password
          </FieldLabel>
          <PasswordInput
            id="reset-confirm-password"
            name="confirmPassword"
            value={confirmPassword}
            onChange={(event) => {
              setConfirmPassword(event.target.value);
              setFieldErrors({});
            }}
            placeholder="Repeat your password"
            autoComplete="new-password"
            maxLength={72}
            disabled={submitting}
            aria-invalid={Boolean(fieldErrors.confirmPassword)}
            aria-describedby={
              fieldErrors.confirmPassword
                ? "reset-confirm-password-error"
                : undefined
            }
          />
          <FieldError
            id="reset-confirm-password-error"
            messages={fieldErrors.confirmPassword}
          />
        </div>

        <Button
          type="submit"
          size="lg"
          className="w-full"
          loading={submitting}
          disabled={submitting}
        >
          {submitting ? "Updating password" : "Update password"}
          {!submitting ? (
            <ArrowRight className="size-4" aria-hidden="true" />
          ) : null}
        </Button>

        <FieldHint>
          Updating your password signs out other active sessions.
        </FieldHint>
      </form>
    </AuthCard>
  );
}

function FieldError({
  id,
  messages,
}: {
  id: string;
  messages?: string[];
}) {
  if (!messages || messages.length === 0) return null;

  return (
    <p id={id} className="mt-1.5 text-xs font-medium text-danger-600">
      {messages[0]}
    </p>
  );
}

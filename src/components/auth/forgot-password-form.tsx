"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldHint, FieldLabel, Input } from "@/components/ui/input";
import { forgotPasswordSchema } from "@/lib/auth/validation";
import { getAuthCallbackUrl } from "@/lib/site-url";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";
import { AuthCard } from "./auth-card";

type FieldErrors = Record<string, string[]>;

export function ForgotPasswordForm() {
  const [email, setEmail] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [sent, setSent] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<FieldErrors>({});

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setError(null);
    setFieldErrors({});

    const parsed = forgotPasswordSchema.safeParse({ email });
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
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        parsed.data.email,
        {
          redirectTo: getAuthCallbackUrl("/reset-password"),
        },
      );

      if (resetError) {
        if (/rate limit|too many/i.test(resetError.message)) {
          setError("Too many reset requests. Wait a moment and try again.");
          return;
        }
        // Do not reveal whether an account exists. Show the same success state
        // for valid-looking email addresses.
        console.error("[auth] Password reset request failed:", resetError.code);
      }

      setSent(true);
    } catch {
      setError("We couldn't reach the authentication service. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthCard
      eyebrow="Password help"
      title="Reset your password"
      description="Enter the email address on your account and we'll send a secure reset link."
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

      {sent ? (
        <div className="space-y-4">
          <Alert tone="success" title="Check your inbox">
            If an account exists for that email, a password reset link is on its
            way. The link expires after a short time.
          </Alert>
          <FieldHint>
            Didn&apos;t receive it? Check spam, or try again in a minute.
          </FieldHint>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <FieldLabel htmlFor="forgot-email">Email</FieldLabel>
            <Input
              id="forgot-email"
              name="email"
              type="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setFieldErrors({});
              }}
              placeholder="you@example.com"
              autoComplete="email"
              inputMode="email"
              maxLength={254}
              disabled={submitting}
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={
                fieldErrors.email ? "forgot-email-error" : undefined
              }
            />
            <FieldError id="forgot-email-error" messages={fieldErrors.email} />
          </div>

          <Button
            type="submit"
            size="lg"
            className="w-full"
            loading={submitting}
            disabled={submitting}
          >
            {submitting ? "Sending reset link" : "Send reset link"}
            {!submitting ? (
              <ArrowRight className="size-4" aria-hidden="true" />
            ) : null}
          </Button>

          <FieldHint>
            For your privacy, we show the same confirmation whether or not an
            account exists.
          </FieldHint>
        </form>
      )}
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

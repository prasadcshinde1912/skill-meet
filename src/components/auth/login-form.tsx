"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldHint, FieldLabel, Input } from "@/components/ui/input";
import { loginSchema } from "@/lib/auth/validation";
import { getAuthCallbackUrl } from "@/lib/site-url";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";
import { AuthCard } from "./auth-card";
import { PasswordInput } from "./password-input";

type FieldErrors = Record<string, string[]>;

export function LoginForm({
  next,
  initialError,
}: {
  next: string;
  initialError?: string | null;
}) {
  const router = useRouter();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(
    initialError ?? null,
  );
  const [notice, setNotice] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<FieldErrors>({});
  const [unconfirmedEmail, setUnconfirmedEmail] = React.useState<string | null>(
    null,
  );
  const [resending, setResending] = React.useState(false);

  function clearFieldError(field: string) {
    setFieldErrors((current) => {
      if (!(field in current)) return current;
      const copy = { ...current };
      delete copy[field];
      return copy;
    });
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setError(null);
    setNotice(null);
    setFieldErrors({});
    setUnconfirmedEmail(null);

    const parsed = loginSchema.safeParse({ email, password });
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
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });

      if (signInError) {
        if (/email not confirmed|not confirmed/i.test(signInError.message)) {
          setUnconfirmedEmail(parsed.data.email);
          setError(
            "Your email isn't verified yet. Check your inbox for the verification link.",
          );
        } else if (/invalid login credentials/i.test(signInError.message)) {
          setError("That email or password is incorrect.");
        } else if (/rate limit|too many/i.test(signInError.message)) {
          setError("Too many sign-in attempts. Wait a moment and try again.");
        } else {
          setError("We couldn't sign you in. Please try again.");
        }
        return;
      }

      router.replace(next);
      router.refresh();
    } catch {
      setError("We couldn't reach the authentication service. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function resendVerification() {
    if (!unconfirmedEmail || resending) return;

    const supabase = getBrowserSupabaseClient();
    if (!supabase) {
      setError("Authentication is not configured on this server.");
      return;
    }

    setResending(true);
    setNotice(null);
    try {
      const { error: resendError } = await supabase.auth.resend({
        type: "signup",
        email: unconfirmedEmail,
        options: {
          emailRedirectTo: getAuthCallbackUrl(next),
        },
      });

      if (resendError) {
        setError(
          /rate limit|too many/i.test(resendError.message)
            ? "Too many emails requested. Wait a minute and try again."
            : "We couldn't resend the verification email. Please try again.",
        );
        return;
      }

      setNotice("Verification email sent. Check your inbox and spam folder.");
    } catch {
      setError("We couldn't reach the authentication service. Try again.");
    } finally {
      setResending(false);
    }
  }

  return (
    <AuthCard
      eyebrow="Welcome back"
      title="Sign in"
      description="Use your email and password to manage meetings and your account."
      footer={
        <>
          New to SkillSwaps Meet?{" "}
          <Link
            href={`/signup?next=${encodeURIComponent(next)}`}
            className="font-semibold text-ink-900 underline underline-offset-2"
          >
            Create an account
          </Link>
        </>
      }
    >
      {error ? (
        <Alert tone="error" className="mb-4">
          <p>{error}</p>
          {unconfirmedEmail ? (
            <button
              type="button"
              onClick={resendVerification}
              disabled={resending}
              className="mt-2 font-semibold text-ink-900 underline underline-offset-2 disabled:opacity-50"
            >
              {resending ? "Sending…" : "Resend verification email"}
            </button>
          ) : null}
        </Alert>
      ) : null}

      {notice ? (
        <Alert tone="success" className="mb-4">
          {notice}
        </Alert>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <FieldLabel htmlFor="login-email">Email</FieldLabel>
          <Input
            id="login-email"
            name="email"
            type="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              clearFieldError("email");
            }}
            placeholder="you@example.com"
            autoComplete="email"
            inputMode="email"
            maxLength={254}
            disabled={submitting}
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={fieldErrors.email ? "login-email-error" : undefined}
          />
          <FieldError id="login-email-error" messages={fieldErrors.email} />
        </div>

        <div>
          <div className="flex items-center justify-between gap-3">
            <FieldLabel htmlFor="login-password">Password</FieldLabel>
            <Link
              href="/forgot-password"
              className="mb-1.5 text-[11px] font-semibold text-ink-500 underline underline-offset-2 hover:text-ink-900"
            >
              Forgot password?
            </Link>
          </div>
          <PasswordInput
            id="login-password"
            name="password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              clearFieldError("password");
            }}
            placeholder="Your password"
            autoComplete="current-password"
            maxLength={72}
            disabled={submitting}
            aria-invalid={Boolean(fieldErrors.password)}
            aria-describedby={
              fieldErrors.password ? "login-password-error" : undefined
            }
          />
          <FieldError id="login-password-error" messages={fieldErrors.password} />
        </div>

        <Button
          type="submit"
          size="lg"
          className="w-full"
          loading={submitting}
          disabled={submitting}
        >
          {submitting ? "Signing in" : "Sign in"}
          {!submitting ? (
            <ArrowRight className="size-4" aria-hidden="true" />
          ) : null}
        </Button>

        <FieldHint>
          Sessions are verified on the server. Guests can still join open
          meetings without signing in.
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

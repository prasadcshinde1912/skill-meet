"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldHint, FieldLabel, Input } from "@/components/ui/input";
import {
  PASSWORD_MIN_LENGTH,
  signupSchema,
} from "@/lib/auth/validation";
import { getAuthCallbackUrl } from "@/lib/site-url";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";
import { AuthCard } from "./auth-card";
import { PasswordInput } from "./password-input";

type FieldErrors = Record<string, string[]>;

export function SignupForm({ next }: { next: string }) {
  const router = useRouter();
  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<FieldErrors>({});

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
    setSuccess(null);
    setFieldErrors({});

    const parsed = signupSchema.safeParse({
      fullName,
      email,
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
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          data: { full_name: parsed.data.fullName },
          emailRedirectTo: getAuthCallbackUrl(next),
        },
      });

      if (signUpError) {
        if (/already registered|already exists/i.test(signUpError.message)) {
          setError(
            "An account with this email may already exist. Try signing in or resetting your password.",
          );
        } else if (/rate limit|too many/i.test(signUpError.message)) {
          setError("Too many sign-up attempts. Wait a moment and try again.");
        } else if (/password/i.test(signUpError.message)) {
          setError("That password doesn't meet the requirements. Try a longer one.");
        } else {
          setError("We couldn't create your account. Please try again.");
        }
        return;
      }

      if (data.session) {
        router.replace(next);
        router.refresh();
        return;
      }

      setSuccess(
        "Check your inbox to verify your email. Once verified, you can sign in and create meetings.",
      );
      setPassword("");
      setConfirmPassword("");
    } catch {
      setError("We couldn't reach the authentication service. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthCard
      eyebrow="Create an account"
      title="Sign up"
      description="Create a free account to host meetings and keep your own meeting history."
      footer={
        <>
          Already have an account?{" "}
          <Link
            href={`/login?next=${encodeURIComponent(next)}`}
            className="font-semibold text-ink-900 underline underline-offset-2"
          >
            Sign in
          </Link>
        </>
      }
    >
      {error ? (
        <Alert tone="error" className="mb-4">
          {error}
        </Alert>
      ) : null}

      {success ? (
        <Alert tone="success" title="Verify your email" className="mb-4">
          {success}
        </Alert>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <FieldLabel htmlFor="signup-name">Full name</FieldLabel>
          <Input
            id="signup-name"
            name="fullName"
            value={fullName}
            onChange={(event) => {
              setFullName(event.target.value);
              clearFieldError("fullName");
            }}
            placeholder="e.g. Amara Okafor"
            autoComplete="name"
            maxLength={40}
            disabled={submitting}
            aria-invalid={Boolean(fieldErrors.fullName)}
            aria-describedby={
              fieldErrors.fullName ? "signup-name-error" : undefined
            }
          />
          <FieldError id="signup-name-error" messages={fieldErrors.fullName} />
        </div>

        <div>
          <FieldLabel htmlFor="signup-email">Email</FieldLabel>
          <Input
            id="signup-email"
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
            aria-describedby={fieldErrors.email ? "signup-email-error" : undefined}
          />
          <FieldError id="signup-email-error" messages={fieldErrors.email} />
        </div>

        <div>
          <FieldLabel htmlFor="signup-password">Password</FieldLabel>
          <PasswordInput
            id="signup-password"
            name="password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              clearFieldError("password");
            }}
            placeholder={`At least ${PASSWORD_MIN_LENGTH} characters`}
            autoComplete="new-password"
            maxLength={72}
            disabled={submitting}
            aria-invalid={Boolean(fieldErrors.password)}
            aria-describedby={
              fieldErrors.password ? "signup-password-error" : undefined
            }
          />
          <FieldError
            id="signup-password-error"
            messages={fieldErrors.password}
          />
          <FieldHint>
            Use at least {PASSWORD_MIN_LENGTH} characters with a letter and a
            number.
          </FieldHint>
        </div>

        <div>
          <FieldLabel htmlFor="signup-confirm-password">
            Confirm password
          </FieldLabel>
          <PasswordInput
            id="signup-confirm-password"
            name="confirmPassword"
            value={confirmPassword}
            onChange={(event) => {
              setConfirmPassword(event.target.value);
              clearFieldError("confirmPassword");
            }}
            placeholder="Repeat your password"
            autoComplete="new-password"
            maxLength={72}
            disabled={submitting}
            aria-invalid={Boolean(fieldErrors.confirmPassword)}
            aria-describedby={
              fieldErrors.confirmPassword
                ? "signup-confirm-password-error"
                : undefined
            }
          />
          <FieldError
            id="signup-confirm-password-error"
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
          {submitting ? "Creating account" : "Create account"}
          {!submitting ? (
            <ArrowRight className="size-4" aria-hidden="true" />
          ) : null}
        </Button>

        <FieldHint>
          We&apos;ll send a verification link to your email. You can join open
          meetings as a guest without an account.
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

"use client";

import * as React from "react";
import { MailCheck } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { getAuthCallbackUrl } from "@/lib/site-url";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";

export function ResendVerification({ email }: { email: string }) {
  const [sending, setSending] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);
  const [failed, setFailed] = React.useState(false);

  async function resend() {
    if (sending) return;

    const supabase = getBrowserSupabaseClient();
    if (!supabase) {
      setFailed(true);
      setMessage("Authentication is not configured on this server.");
      return;
    }

    setSending(true);
    setMessage(null);
    setFailed(false);

    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email,
        options: {
          emailRedirectTo: getAuthCallbackUrl("/account"),
        },
      });

      if (error) {
        setFailed(true);
        setMessage(
          /rate limit|too many/i.test(error.message)
            ? "Too many emails requested. Wait a minute and try again."
            : "We couldn't resend the verification email. Please try again.",
        );
        return;
      }

      setMessage("Verification email sent. Check your inbox and spam folder.");
    } catch {
      setFailed(true);
      setMessage("We couldn't reach the authentication service. Try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-3">
      <Button
        type="button"
        variant="outline"
        size="sm"
        loading={sending}
        onClick={resend}
      >
        <MailCheck className="size-4" aria-hidden="true" />
        {sending ? "Sending" : "Resend verification email"}
      </Button>

      {message ? (
        <Alert tone={failed ? "error" : "success"}>{message}</Alert>
      ) : null}
    </div>
  );
}

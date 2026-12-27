import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { safeCallbackPath } from "@/lib/auth/redirect";
import { getRequestSiteOrigin } from "@/lib/site-url";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const ALLOWED_OTP_TYPES = new Set<EmailOtpType>([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);

function errorRedirect(origin: string, code: string, next: string) {
  const url = new URL("/login", origin);
  url.searchParams.set("error", code);
  url.searchParams.set("next", next);
  return NextResponse.redirect(url);
}

/**
 * PKCE callback for email verification and password recovery links.
 *
 * Supabase redirects here with a one-time `code` (or `token_hash`), which is
 * exchanged for a server-verified session. No session is created from a raw
 * query parameter without verification.
 */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const origin = getRequestSiteOrigin(request);
  if (!origin) return new NextResponse(null, { status: 503 });
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  const next = safeCallbackPath(url.searchParams.get("next"), "/account");

  if (url.searchParams.get("error") || url.searchParams.get("error_code")) {
    return errorRedirect(origin, "link-invalid", next);
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return errorRedirect(origin, "not-configured", next);
  }

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      console.error("[auth/callback] Code exchange failed:", error.code);
      return errorRedirect(origin, "link-invalid", next);
    }
    return NextResponse.redirect(new URL(next, origin));
  }

  if (tokenHash && type && ALLOWED_OTP_TYPES.has(type as EmailOtpType)) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: type as EmailOtpType,
    });
    if (error) {
      console.error("[auth/callback] OTP verification failed:", error.code);
      return errorRedirect(origin, "link-invalid", next);
    }
    return NextResponse.redirect(new URL(next, origin));
  }

  return errorRedirect(origin, "link-invalid", next);
}

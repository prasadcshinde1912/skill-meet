/**
 * Safe post-auth redirects.
 *
 * Only same-origin, application-relative paths are accepted. This prevents an
 * attacker from using the `next` query parameter as an open redirect after
 * login, signup or email verification.
 */

const AUTH_PATHS = [
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/auth/",
];

function parseInternalPath(value: string | null | undefined): string | null {
  if (!value) return null;

  const trimmed = value.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  if (trimmed.includes("\\") || /[\u0000-\u001f\u007f]/.test(trimmed)) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed, "https://skillswaps.invalid");
  } catch {
    return null;
  }

  if (parsed.origin !== "https://skillswaps.invalid" || parsed.pathname.startsWith("//")) return null;

  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}

function matchesPath(path: string, candidate: string): boolean {
  if (candidate.endsWith("/")) return path.startsWith(candidate);
  return path === candidate || path.startsWith(`${candidate}?`);
}

/** Redirect target for normal sign-in / sign-up flows. */
export function safeNextPath(
  value: string | null | undefined,
  fallback = "/account",
): string {
  const path = parseInternalPath(value);
  if (!path) return fallback;
  if (AUTH_PATHS.some((authPath) => matchesPath(path, authPath))) {
    return fallback;
  }
  return path;
}

/**
 * Redirect target for the email/OTP callback. It must allow `/reset-password`
 * (the recovery flow) while still rejecting open redirects and auth loops.
 */
export function safeCallbackPath(
  value: string | null | undefined,
  fallback = "/account",
): string {
  const path = parseInternalPath(value);
  if (!path) return fallback;

  if (
    matchesPath(path, "/login") ||
    matchesPath(path, "/signup") ||
    matchesPath(path, "/forgot-password") ||
    // Never send the callback back to itself; that would be a redirect loop.
    matchesPath(path, "/auth/")
  ) {
    return fallback;
  }

  return path;
}

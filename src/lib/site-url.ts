/**
 * Canonical public origin used to build Supabase auth email links.
 *
 * Auth emails must point at a stable, absolute origin. Building them from
 * `window.location.origin` is fragile: a link generated on a local or preview
 * origin keeps that origin forever, and an email opened on a phone then fails
 * with ERR_CONNECTION_REFUSED. Production therefore uses
 * `NEXT_PUBLIC_SITE_URL`, with the current browser origin and localhost as
 * development fallbacks only.
 *
 * `NEXT_PUBLIC_*` values are inlined at build time (see the Next.js
 * environment-variables guide), so set `NEXT_PUBLIC_SITE_URL` in Vercel
 * before producing the deployment that sends the emails.
 */

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);
const LOCAL_FALLBACK = "http://localhost:3000";
const CALLBACK_PATH = "/auth/callback";

type SiteOriginRequest = {
  url: string;
  headers: Headers;
};

function toOrigin(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password) return null;

    // Plain HTTP is only a development fallback; a deployed app must use
    // HTTPS so the browser cookie and email links stay on the secure origin.
    if (
      url.protocol === "http:" &&
      !LOCAL_HOSTS.has(url.hostname.toLowerCase())
    ) {
      return null;
    }

    return url.origin;
  } catch {
    return null;
  }
}

function normalizeConfiguredOrigin(raw: string | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;

  // Accept a bare host (`app.example.com`) as HTTPS, but never guess a
  // protocol for a value that already has one.
  const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(value)
    ? value
    : `https://${value}`;

  return toOrigin(candidate);
}

function isLocalOrigin(origin: string): boolean {
  try {
    return LOCAL_HOSTS.has(new URL(origin).hostname.toLowerCase());
  } catch {
    return false;
  }
}

function browserOrigin(): string | null {
  if (typeof window === "undefined") return null;
  const origin = window.location?.origin;
  if (!origin || origin === "null") return null;
  return toOrigin(origin);
}

function firstHeaderValue(value: string | null): string | null {
  const first = value?.split(",")[0]?.trim();
  return first ? first : null;
}

/** The validated `NEXT_PUBLIC_SITE_URL` origin, or null when unset/invalid. */
export function getConfiguredSiteUrl(): string | null {
  return normalizeConfiguredOrigin(process.env.NEXT_PUBLIC_SITE_URL);
}

/**
 * Site origin for client-side auth calls.
 *
 * Prefers `NEXT_PUBLIC_SITE_URL`. If the deployed bundle was accidentally
 * built with a localhost value, the real browser origin wins so production
 * emails cannot point back at the visitor's machine.
 */
export function getSiteUrl(): string {
  const configured = getConfiguredSiteUrl();
  const runtime = browserOrigin();

  if (
    configured &&
    runtime &&
    isLocalOrigin(configured) &&
    !isLocalOrigin(runtime)
  ) {
    return runtime;
  }

  return configured ?? runtime ?? LOCAL_FALLBACK;
}

/**
 * Site origin for server route handlers (the auth callback).
 *
 * Prefers a non-local `NEXT_PUBLIC_SITE_URL`, then the reverse-proxy headers
 * Vercel sets, then the request URL. This keeps redirects on the deployed
 * HTTPS host even if the environment variable has not been configured yet.
 */
export function getRequestSiteOrigin(request: SiteOriginRequest): string {
  const configured = getConfiguredSiteUrl();
  if (configured && !isLocalOrigin(configured)) return configured;

  const forwardedHost = firstHeaderValue(
    request.headers.get("x-forwarded-host"),
  );
  const forwardedProto = firstHeaderValue(
    request.headers.get("x-forwarded-proto"),
  )?.toLowerCase();

  if (
    forwardedHost &&
    (forwardedProto === "https" || forwardedProto === "http")
  ) {
    const forwarded = toOrigin(`${forwardedProto}://${forwardedHost}`);
    if (forwarded && !isLocalOrigin(forwarded)) return forwarded;
  }

  const requestOrigin = toOrigin(request.url);
  if (requestOrigin && !isLocalOrigin(requestOrigin)) return requestOrigin;

  return configured ?? requestOrigin ?? browserOrigin() ?? LOCAL_FALLBACK;
}

/**
 * Absolute Supabase callback URL for signup verification, resends and
 * password recovery. `next` is always an application-relative path.
 */
export function getAuthCallbackUrl(next = "/account"): string {
  const safeNext =
    next.startsWith("/") && !next.startsWith("//") && !next.includes("\\")
      ? next
      : "/account";

  return `${getSiteUrl()}${CALLBACK_PATH}?next=${encodeURIComponent(safeNext)}`;
}

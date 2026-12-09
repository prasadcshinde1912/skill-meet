import "server-only";

import { NextResponse } from "next/server";

export type ApiErrorBody = {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
};

export function apiError(
  status: number,
  code: string,
  message: string,
  details?: unknown,
): NextResponse<ApiErrorBody> {
  return NextResponse.json(
    { error: { code, message, ...(details === undefined ? {} : { details }) } },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}

export function noStoreJson<T>(body: T, init?: ResponseInit) {
  return NextResponse.json(body, {
    ...init,
    headers: {
      "Cache-Control": "no-store",
      ...init?.headers,
    },
  });
}

/**
 * Request identifier for rate limiting. In production behind a trusted proxy,
 * configure the proxy to overwrite these headers. Do not trust arbitrary
 * client-supplied values for security-critical decisions.
 */
export function getClientIdentifier(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }

  return (
    request.headers.get("x-real-ip")?.trim() ||
    request.headers.get("cf-connecting-ip")?.trim() ||
    "unknown"
  );
}

/**
 * Basic same-origin guard for JSON mutation endpoints. Browsers send Origin on
 * cross-origin fetch requests; rejecting mismatches protects against casual
 * CSRF attempts. This is defense-in-depth, not a replacement for real auth.
 */
export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;

  const forwardedHost = request.headers.get("x-forwarded-host");
  const host = forwardedHost
    ? forwardedHost.split(",")[0]?.trim()
    : request.headers.get("host")?.trim();

  if (!host) return false;

  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function rejectCrossOrigin(request: Request) {
  if (isSameOriginRequest(request)) return null;

  return apiError(
    403,
    "CROSS_ORIGIN_REQUEST",
    "This request was blocked because it did not come from this application.",
  );
}

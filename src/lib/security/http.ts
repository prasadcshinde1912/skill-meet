import "server-only";

import { NextResponse } from "next/server";
import type { z } from "zod";
import { getRequestSiteOrigin } from "@/lib/site-url";
import { checkRateLimit, type LimitScope } from "./rate-limit";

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

export function unavailable() {
  return apiError(503, "MEETING_UNAVAILABLE", "Meetings are unavailable right now. Try again later.");
}

export async function guardRequest(request: Request, scope: LimitScope) {
  const expected = getRequestSiteOrigin(request);
  if (!expected) return unavailable();
  const origin = request.headers.get("origin");
  if ((origin !== null && origin !== expected) ||
      (!origin && request.method === "POST" && process.env.NODE_ENV === "production") ||
      request.headers.get("sec-fetch-site") === "cross-site") {
    return apiError(403, "CROSS_ORIGIN_REQUEST", "This request was blocked.");
  }
  const retry = await checkRateLimit(request.headers, scope);
  if (retry === null) return unavailable();
  if (!retry) return null;
  const response = apiError(429, "RATE_LIMITED", `Too many attempts. Try again in ${retry} seconds.`);
  response.headers.set("Retry-After", String(retry));
  return response;
}

export async function readInput<T>(
  request: Request, scope: LimitScope, schema: z.ZodType<T>, max = 4000,
): Promise<{ error: NextResponse } | { data: T }> {
  const blocked = await guardRequest(request, scope);
  if (blocked) return { error: blocked };
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return { error: apiError(415, "UNSUPPORTED_MEDIA_TYPE", "Send the request as JSON.") };
  }
  const large = () => ({ error: apiError(413, "PAYLOAD_TOO_LARGE", "The request is too large.") });
  if (Number(request.headers.get("content-length")) > max) return large();
  try {
    const reader = request.body?.getReader();
    if (!reader) throw new Error();
    const bytes = new Uint8Array(max);
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.length > max) {
        void reader.cancel().catch(() => {});
        return large();
      }
      bytes.set(value, size);
      size += value.length;
    }
    const parsed = schema.safeParse(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size))));
    if (parsed.success) return { data: parsed.data };
    return { error: apiError(400, "INVALID_INPUT", "Check the meeting details and try again.") };
  } catch {
    return { error: apiError(400, "INVALID_JSON", "The request body is not valid JSON.") };
  }
}

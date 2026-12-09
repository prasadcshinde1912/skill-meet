import { z } from "zod";
import { resolveInviteCode } from "@/lib/meetings/resolve";
import { checkRateLimit } from "@/lib/security/rate-limit";
import {
  apiError,
  getClientIdentifier,
  noStoreJson,
  rejectCrossOrigin,
} from "@/lib/security/http";
import { inviteCodeSchema } from "@/lib/validation/meeting";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const resolveInviteCodeSchema = z.object({
  inviteCode: inviteCodeSchema,
});

export async function POST(request: Request) {
  const crossOrigin = rejectCrossOrigin(request);
  if (crossOrigin) return crossOrigin;

  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    return apiError(
      415,
      "UNSUPPORTED_MEDIA_TYPE",
      "Send the request as JSON.",
    );
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > 10_000) {
    return apiError(413, "PAYLOAD_TOO_LARGE", "The request is too large.");
  }

  const rateLimit = checkRateLimit(
    `invite-resolve:${getClientIdentifier(request)}`,
    30,
    60_000,
  );
  if (!rateLimit.allowed) {
    return apiError(
      429,
      "RATE_LIMITED",
      `Too many invite-code lookups. Try again in ${rateLimit.retryAfterSeconds} seconds.`,
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "INVALID_JSON", "The request body is not valid JSON.");
  }

  const parsed = resolveInviteCodeSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      400,
      "INVALID_INPUT",
      "Enter the 6-character invite code from the host.",
      { fieldErrors: z.flattenError(parsed.error).fieldErrors },
    );
  }

  try {
    const roomName = await resolveInviteCode(parsed.data.inviteCode);
    if (!roomName) {
      return apiError(
        404,
        "INVITE_CODE_NOT_FOUND",
        "We couldn't find a meeting with that invite code. Check the code or ask the host for a fresh link.",
      );
    }

    // Only the internal room name is returned. Access, lock and waiting-room
    // checks are repeated by the meeting page and token route.
    return noStoreJson({ roomName });
  } catch (error) {
    console.error(
      "[api/meetings/resolve] Failed to resolve invite code:",
      error instanceof Error ? error.name : "unknown error",
    );
    return apiError(
      502,
      "INVITE_LOOKUP_FAILED",
      "We couldn't look up that invite code. Try again in a moment.",
    );
  }
}

import { z } from "zod";
import { getLiveKitConfig } from "@/lib/env";
import {
  findMeetingRoom,
  LiveKitNotConfiguredError,
  type MeetingRoomDetails,
} from "@/lib/livekit/server";
import { getMeetingWaitingStatus } from "@/lib/meetings/repository";
import { checkRateLimit } from "@/lib/security/rate-limit";
import {
  apiError,
  getClientIdentifier,
  noStoreJson,
  rejectCrossOrigin,
} from "@/lib/security/http";
import { waitingRequestCredentialsSchema } from "@/lib/validation/meeting";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Poll one waiting-room request. The request id alone is not enough: the
 * caller must present the 256-bit secret generated when the request was made.
 */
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
  if (Number.isFinite(contentLength) && contentLength > 4_000) {
    return apiError(413, "PAYLOAD_TOO_LARGE", "The request is too large.");
  }

  const rateLimit = checkRateLimit(
    `waiting:${getClientIdentifier(request)}`,
    180,
    60_000,
  );
  if (!rateLimit.allowed) {
    return apiError(
      429,
      "RATE_LIMITED",
      `Too many waiting-room checks. Try again in ${rateLimit.retryAfterSeconds} seconds.`,
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "INVALID_JSON", "The request body is not valid JSON.");
  }

  const parsed = waitingRequestCredentialsSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      400,
      "INVALID_INPUT",
      "We couldn't verify that waiting-room request.",
      { fieldErrors: z.flattenError(parsed.error).fieldErrors },
    );
  }

  try {
    const waiting = await getMeetingWaitingStatus(parsed.data);

    if (waiting.status === "not-found") {
      return apiError(
        404,
        "WAITING_REQUEST_NOT_FOUND",
        "We couldn't find that waiting-room request. It may have expired.",
      );
    }

    if (waiting.status === "not-configured") {
      return apiError(
        503,
        "WAITING_ROOM_NOT_CONFIGURED",
        "The waiting room isn't configured on this server yet.",
      );
    }

    if (waiting.status === "schema-missing") {
      return apiError(
        503,
        "WAITING_ROOM_NOT_CONFIGURED",
        "The waiting room isn't set up yet. Apply the latest Supabase migration.",
      );
    }

    if (waiting.status === "unavailable") {
      return apiError(
        502,
        "WAITING_ROOM_UNAVAILABLE",
        "We couldn't check your waiting-room request. Try again in a moment.",
      );
    }

    if (!("roomName" in waiting)) {
      return apiError(
        502,
        "WAITING_ROOM_UNAVAILABLE",
        "We couldn't check your waiting-room request. Try again in a moment.",
      );
    }

    if (!waiting.roomName) {
      return apiError(
        404,
        "WAITING_REQUEST_NOT_FOUND",
        "We couldn't find that waiting-room request. It may have expired.",
      );
    }

    if (!getLiveKitConfig()) {
      return apiError(
        503,
        "LIVEKIT_NOT_CONFIGURED",
        "LiveKit is not configured on this server yet.",
      );
    }

    // The database keeps meeting history after a LiveKit room ends. Check the
    // live room so waiters are not left polling a meeting that is over.
    let room: MeetingRoomDetails | null;
    try {
      room = await findMeetingRoom(waiting.roomName);
    } catch (error) {
      if (error instanceof LiveKitNotConfiguredError) {
        return apiError(
          503,
          "LIVEKIT_NOT_CONFIGURED",
          "LiveKit is not configured on this server yet.",
        );
      }
      throw error;
    }

    if (!room) {
      return apiError(
        404,
        "MEETING_NOT_FOUND",
        "This meeting has ended. Ask the host for a fresh invite link.",
      );
    }

    // Runtime room metadata is authoritative for lock/waiting-room policy.
    // Use the request's own state, not the RPC's folded-in database flags, so
    // stale control columns cannot block or bypass the live room policy.
    // Terminal states are reported as-is; lock still overrides pending or
    // admitted requests because a token would be refused until it is unlocked.
    const { requestStatus } = waiting;
    const terminal =
      requestStatus === "rejected" ||
      requestStatus === "expired" ||
      requestStatus === "cancelled";

    const effectiveStatus = terminal
      ? requestStatus
      : room.isLocked
        ? "locked"
        : !room.waitingRoomEnabled
          ? "not-required"
          : requestStatus;

    return noStoreJson({
      status: effectiveStatus,
      roomName: room.name,
      displayName: waiting.displayName,
      isLocked: room.isLocked,
      waitingRoomEnabled: room.waitingRoomEnabled,
    });
  } catch (error) {
    console.error(
      "[api/waiting/status] Failed to check request:",
      error instanceof Error ? error.name : "unknown error",
    );
    return apiError(
      502,
      "WAITING_ROOM_UNAVAILABLE",
      "We couldn't check your waiting-room request. Try again in a moment.",
    );
  }
}

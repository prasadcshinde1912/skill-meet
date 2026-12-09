import { randomUUID } from "node:crypto";
import { z } from "zod";
import { authorizeRoomAccess } from "@/lib/auth/access";
import { getCurrentUser } from "@/lib/auth/session";
import { getLiveKitConfig } from "@/lib/env";
import {
  createParticipantToken,
  findMeetingRoom,
  LiveKitNotConfiguredError,
  safeLiveKitErrorMessage,
} from "@/lib/livekit/server";
import {
  consumeMeetingWaitingRequest,
  getMeetingInviteCode,
  getMeetingWaitingStatus,
  requestMeetingAccess,
} from "@/lib/meetings/repository";
import { checkRateLimit } from "@/lib/security/rate-limit";
import {
  apiError,
  getClientIdentifier,
  noStoreJson,
  rejectCrossOrigin,
} from "@/lib/security/http";
import { joinMeetingSchema } from "@/lib/validation/meeting";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
    `token:${getClientIdentifier(request)}`,
    30,
    60_000,
  );
  if (!rateLimit.allowed) {
    return apiError(
      429,
      "RATE_LIMITED",
      `Too many join attempts. Try again in ${rateLimit.retryAfterSeconds} seconds.`,
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "INVALID_JSON", "The request body is not valid JSON.");
  }

  const parsed = joinMeetingSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      400,
      "INVALID_INPUT",
      "Please check your name and meeting code.",
      { fieldErrors: z.flattenError(parsed.error).fieldErrors },
    );
  }

  const config = getLiveKitConfig();
  if (!config) {
    return apiError(
      503,
      "LIVEKIT_NOT_CONFIGURED",
      "LiveKit is not configured on this server yet.",
    );
  }

  try {
    const room = await findMeetingRoom(parsed.data.roomName);
    if (!room) {
      return apiError(
        404,
        "MEETING_NOT_FOUND",
        "This meeting doesn't exist or has already ended. Ask the host for a fresh invite link.",
      );
    }

    // New rooms carry the short code in metadata. Older persisted meetings
    // get theirs from the backfilled database row; an unavailable optional
    // migration must never block joining.
    const inviteCode =
      room.inviteCode ?? (await getMeetingInviteCode(room.name));

    const user = await getCurrentUser();
    const decision = await authorizeRoomAccess({
      room,
      user,
    });

    if (!decision.allowed) {
      if (decision.reason === "auth-required") {
        return apiError(
          401,
          "AUTH_REQUIRED",
          "This meeting is limited to signed-in accounts. Sign in to join.",
        );
      }

      return apiError(
        403,
        "NOT_AUTHORIZED",
        "You don't have permission to join this meeting.",
      );
    }

    const isHost = decision.reason === "owner-access";

    // Lock is checked before any token is minted. Existing connected
    // participants keep their LiveKit session; only new joins are refused.
    if (!isHost && room.isLocked) {
      return apiError(
        423,
        "MEETING_LOCKED",
        "The host locked this meeting. New participants can't join right now.",
      );
    }

    const hasWaitingId = Boolean(parsed.data.waitingRequestId);
    const hasWaitingSecret = Boolean(parsed.data.waitingRequestSecret);

    if (hasWaitingId !== hasWaitingSecret) {
      return apiError(
        400,
        "INVALID_WAITING_REQUEST",
        "Your waiting-room request is incomplete. Try joining again.",
      );
    }

    // Set only when an admitted request is being exchanged for a token. The
    // admission is marked consumed after a token is minted so the same request
    // cannot be replayed to rejoin after a host removes the participant.
    let redemption: { requestId: string; requestSecret: string } | null = null;

    if (!isHost && room.waitingRoomEnabled) {
      if (parsed.data.waitingRequestId && parsed.data.waitingRequestSecret) {
        const waiting = await getMeetingWaitingStatus({
          requestId: parsed.data.waitingRequestId,
          requestSecret: parsed.data.waitingRequestSecret,
        });

        if (
          "roomName" in waiting &&
          waiting.roomName &&
          waiting.roomName !== room.name
        ) {
          return apiError(
            403,
            "WAITING_REQUEST_INVALID",
            "That waiting-room request belongs to a different meeting.",
          );
        }

        // The database outcome folds in stored meeting flags. LiveKit room
        // metadata already decided that this room is unlocked and uses a
        // waiting room, so only the request's own state matters here.
        if (!("requestStatus" in waiting)) {
          if (waiting.status === "not-found") {
            return apiError(
              403,
              "WAITING_REQUEST_INVALID",
              "We couldn't verify your waiting-room request. Try joining again.",
            );
          }

          return apiError(
            503,
            "WAITING_ROOM_NOT_CONFIGURED",
            "The waiting room isn't available yet. Apply the latest Supabase migration and try again.",
          );
        }

        switch (waiting.requestStatus) {
          case "admitted":
            redemption = {
              requestId: parsed.data.waitingRequestId,
              requestSecret: parsed.data.waitingRequestSecret,
            };
            break;
          case "pending":
            return noStoreJson(
              {
                status: "waiting",
                roomName: room.name,
                title: room.title,
                participantName: parsed.data.participantName,
                requestId: parsed.data.waitingRequestId,
                requestSecret: parsed.data.waitingRequestSecret,
                isLocked: room.isLocked,
                waitingRoomEnabled: room.waitingRoomEnabled,
              },
              { status: 202 },
            );
          case "rejected":
            return apiError(
              403,
              "WAITING_REJECTED",
              "The host didn't admit this request. Ask the host to let you in again.",
            );
          case "expired":
          case "cancelled":
            return apiError(
              403,
              "WAITING_REQUEST_EXPIRED",
              "Your waiting-room request expired. Try joining again.",
            );
          default:
            return apiError(
              503,
              "WAITING_ROOM_NOT_CONFIGURED",
              "The waiting room isn't available yet. Apply the latest Supabase migration and try again.",
            );
        }
      } else {
        const access = await requestMeetingAccess({
          roomName: room.name,
          displayName: parsed.data.participantName,
        });

        if (access.status === "pending") {
          return noStoreJson(
            {
              status: "waiting",
              roomName: room.name,
              title: room.title,
              participantName: parsed.data.participantName,
              requestId: access.requestId,
              requestSecret: access.requestSecret,
              isLocked: room.isLocked,
              waitingRoomEnabled: room.waitingRoomEnabled,
            },
            { status: 202 },
          );
        }

        if (access.status === "not-required") {
          // LiveKit says this room needs approval but the database row says it
          // does not. Never mint a token on that disagreement; ask the guest to
          // retry after the host state settles.
          return apiError(
            503,
            "WAITING_ROOM_SYNC",
            "We couldn't confirm the waiting room. Try joining again in a moment.",
          );
        } else if (access.status === "locked") {
          return apiError(
            423,
            "MEETING_LOCKED",
            "The host locked this meeting. New participants can't join right now.",
          );
        } else if (access.status === "not-found") {
          return apiError(
            404,
            "MEETING_NOT_FOUND",
            "This meeting doesn't exist or has already ended. Ask the host for a fresh invite link.",
          );
        } else if (access.status === "full") {
          return apiError(
            429,
            "WAITING_ROOM_FULL",
            "The waiting room is full. Try again in a few minutes.",
          );
        } else if (access.status === "invalid") {
          return apiError(
            400,
            "INVALID_INPUT",
            "Check the display name you entered and try again.",
          );
        } else {
          return apiError(
            503,
            "WAITING_ROOM_NOT_CONFIGURED",
            "The waiting room isn't available yet. Apply the latest Supabase migration and try again.",
          );
        }
      }
    }

    const identity = user.id ? user.id : `guest_${randomUUID()}`;

    const token = await createParticipantToken({
      roomName: room.name,
      identity,
      displayName: parsed.data.participantName,
      // Trusted room metadata is the source of truth for a host-applied mute.
      canPublishMicrophone:
        !room.microphoneMutedIdentities.includes(identity),
    });

    if (redemption) {
      const consumed = await consumeMeetingWaitingRequest(redemption);
      if (!consumed.ok) {
        // The token is never returned. Ask for a fresh host approval rather
        // than allowing one admission to be reused.
        return apiError(
          403,
          "WAITING_REQUEST_INVALID",
          "That waiting-room approval was already used. Ask the host to admit you again.",
        );
      }
    }

    return noStoreJson({
      token,
      serverUrl: config.serverUrl,
      roomName: room.name,
      inviteCode,
      title: room.title,
      identity,
      participantName: parsed.data.participantName,
      // Surfaced so the client can show the server's access decision.
      accessMode: decision.reason,
      isHost,
      role: isHost ? "host" : "participant",
      isLocked: room.isLocked,
      waitingRoomEnabled: room.waitingRoomEnabled,
    });
  } catch (error) {
    if (error instanceof LiveKitNotConfiguredError) {
      return apiError(
        503,
        "LIVEKIT_NOT_CONFIGURED",
        "LiveKit is not configured on this server yet.",
      );
    }

    console.error(
      "[api/token] Failed to issue token:",
      safeLiveKitErrorMessage(error),
    );
    return apiError(
      502,
      "TOKEN_FAILED",
      "We couldn't connect you to the meeting. Please try again.",
    );
  }
}

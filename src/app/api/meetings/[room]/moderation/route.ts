import { z } from "zod";
import { isRoomOwner } from "@/lib/auth/access";
import { getCurrentUser } from "@/lib/auth/session";
import { getLiveKitConfig } from "@/lib/env";
import {
  findMeetingRoom,
  listRoomParticipantStates,
  LiveKitNotConfiguredError,
  muteParticipantMicrophone,
  removeRoomParticipant,
  requestParticipantUnmute,
  roomHasParticipant,
  safeLiveKitErrorMessage,
  updateMeetingRoomControls,
  updateRoomMicrophoneModeration,
} from "@/lib/livekit/server";
import {
  decideWaitingRequest,
  listWaitingRequests,
  updateMeetingControls,
} from "@/lib/meetings/repository";
import { checkRateLimit } from "@/lib/security/rate-limit";
import {
  apiError,
  getClientIdentifier,
  noStoreJson,
  rejectCrossOrigin,
} from "@/lib/security/http";
import {
  moderationActionSchema,
  roomNameSchema,
} from "@/lib/validation/meeting";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteProps = {
  params: Promise<{ room: string }>;
};

async function loadAuthorizedRoom(request: Request, params: RouteProps["params"]) {
  const { room } = await params;
  const normalized = (room ?? "").trim().toLowerCase();
  const parsedRoom = roomNameSchema.safeParse(normalized);

  if (!parsedRoom.success) {
    return {
      error: apiError(
        400,
        "INVALID_ROOM",
        "That meeting code isn't valid.",
      ),
    };
  }

  if (!getLiveKitConfig()) {
    return {
      error: apiError(
        503,
        "LIVEKIT_NOT_CONFIGURED",
        "LiveKit is not configured on this server yet.",
      ),
    };
  }

  const user = await getCurrentUser();
  if (!user.id) {
    return {
      error: apiError(
        401,
        "AUTH_REQUIRED",
        "Sign in with the meeting owner's account to use host controls.",
      ),
    };
  }

  try {
    const details = await findMeetingRoom(parsedRoom.data);
    if (!details) {
      return {
        error: apiError(
          404,
          "MEETING_NOT_FOUND",
          "This meeting doesn't exist or has already ended.",
        ),
      };
    }

    // Host privileges come from the verified Supabase user id matching the
    // owner id written by this server into LiveKit room metadata. Client
    // flags, participant metadata and a known room code are never enough.
    if (!isRoomOwner({ room: details, user })) {
      return {
        error: apiError(
          403,
          "HOST_REQUIRED",
          "Only the meeting owner can use host controls.",
        ),
      };
    }

    return { details, user, roomName: details.name };
  } catch (error) {
    if (error instanceof LiveKitNotConfiguredError) {
      return {
        error: apiError(
          503,
          "LIVEKIT_NOT_CONFIGURED",
          "LiveKit is not configured on this server yet.",
        ),
      };
    }

    console.error(
      "[api/moderation] Failed to load room:",
      safeLiveKitErrorMessage(error),
    );
    return {
      error: apiError(
        502,
        "MEETING_UNAVAILABLE",
        "We couldn't load this meeting right now. Try again in a moment.",
      ),
    };
  }
}

/**
 * Persist "this identity was host-muted" in trusted room metadata so a later
 * reconnect with the same identity cannot publish the microphone from a fresh
 * token. The live permission update is authoritative; a metadata write failure
 * is logged and must not turn a successful mute into an API error.
 */
async function persistMicrophoneModeration(
  roomName: string,
  patch: { mute?: string[]; allow?: string[] },
) {
  try {
    await updateRoomMicrophoneModeration(roomName, patch);
  } catch (error) {
    console.warn(
      "[api/moderation] Failed to persist microphone moderation:",
      safeLiveKitErrorMessage(error),
    );
  }
}

export async function GET(request: Request, { params }: RouteProps) {
  const rateLimit = checkRateLimit(
    `moderation:get:${getClientIdentifier(request)}`,
    240,
    60_000,
  );
  if (!rateLimit.allowed) {
    return apiError(
      429,
      "RATE_LIMITED",
      `Too many host-control checks. Try again in ${rateLimit.retryAfterSeconds} seconds.`,
    );
  }

  const authorized = await loadAuthorizedRoom(request, params);
  if ("error" in authorized) return authorized.error;

  const waiting = await listWaitingRequests({
    roomName: authorized.roomName,
    ownerId: authorized.user.id!,
  });

  return noStoreJson({
    isHost: true,
    isLocked: authorized.details.isLocked,
    waitingRoomEnabled: authorized.details.waitingRoomEnabled,
    waitingRoomStatus: waiting.status,
    waitingRequests:
      waiting.status === "ok"
        ? waiting.requests.map((entry) => ({
            id: entry.id,
            displayName: entry.displayName,
            createdAt: entry.createdAt,
          }))
        : [],
  });
}

export async function POST(request: Request, { params }: RouteProps) {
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
    `moderation:post:${getClientIdentifier(request)}`,
    60,
    60_000,
  );
  if (!rateLimit.allowed) {
    return apiError(
      429,
      "RATE_LIMITED",
      `Too many host actions. Try again in ${rateLimit.retryAfterSeconds} seconds.`,
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "INVALID_JSON", "The request body is not valid JSON.");
  }

  const parsed = moderationActionSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      400,
      "INVALID_INPUT",
      "That host action isn't valid.",
      { fieldErrors: z.flattenError(parsed.error).fieldErrors },
    );
  }

  const authorized = await loadAuthorizedRoom(request, params);
  if ("error" in authorized) return authorized.error;

  const { details, user, roomName } = authorized;

  try {
    if (parsed.data.action === "lock" || parsed.data.action === "unlock") {
      const nextLocked = parsed.data.action === "lock";

      if (details.isLocked === nextLocked) {
        return noStoreJson({
          ok: true,
          isLocked: details.isLocked,
          waitingRoomEnabled: details.waitingRoomEnabled,
        });
      }

      const updated = await updateMeetingRoomControls(roomName, {
        isLocked: nextLocked,
      });
      if (!updated) {
        return apiError(
          404,
          "MEETING_NOT_FOUND",
          "This meeting doesn't exist or has already ended.",
        );
      }

      // Persist for audit/history. LiveKit metadata is the trusted runtime
      // source, so a missing optional migration must not silently unlock the
      // live room.
      const stored = await updateMeetingControls({
        roomName,
        ownerId: user.id!,
        patch: { isLocked: nextLocked },
      });
      if (!stored.ok && stored.reason !== "not-found") {
        console.warn(
          "[api/moderation] Lock state was not persisted:",
          stored.reason,
        );
      }

      return noStoreJson({
        ok: true,
        isLocked: updated.isLocked,
        waitingRoomEnabled: updated.waitingRoomEnabled,
      });
    }

    if (parsed.data.action === "admit" || parsed.data.action === "reject") {
      const decision = await decideWaitingRequest({
        requestId: parsed.data.requestId,
        roomName,
        ownerId: user.id!,
        decision: parsed.data.action,
      });

      if (!decision.ok) {
        if (decision.reason === "not-found") {
          return apiError(
            404,
            "WAITING_REQUEST_NOT_FOUND",
            "That waiting-room request is no longer pending.",
          );
        }
        if (decision.reason === "not-configured") {
          return apiError(
            503,
            "WAITING_ROOM_NOT_CONFIGURED",
            "The waiting room isn't configured on this server yet.",
          );
        }
        if (decision.reason === "schema-missing") {
          return apiError(
            503,
            "WAITING_ROOM_NOT_CONFIGURED",
            "The waiting room isn't set up yet. Apply the latest Supabase migration.",
          );
        }
        return apiError(
          502,
          "WAITING_ROOM_UNAVAILABLE",
          "We couldn't update that waiting-room request. Try again.",
        );
      }

      return noStoreJson({ ok: true });
    }

    if (parsed.data.action === "mute-all") {
      const participants = await listRoomParticipantStates(roomName);
      const targets = participants.filter(
        (participant) => participant.identity !== user.id,
      );

      if (targets.length === 0) {
        return noStoreJson({ ok: true, mutedCount: 0, failedCount: 0 });
      }

      const results = await Promise.allSettled(
        targets.map((participant) =>
          muteParticipantMicrophone(roomName, participant.identity),
        ),
      );
      const mutedIdentities = targets
        .filter((_, index) => results[index]?.status === "fulfilled")
        .map((participant) => participant.identity);
      const failedCount = results.length - mutedIdentities.length;

      if (mutedIdentities.length > 0) {
        await persistMicrophoneModeration(roomName, {
          mute: mutedIdentities,
        });
      }

      if (mutedIdentities.length === 0 && failedCount > 0) {
        return apiError(
          502,
          "MODERATION_FAILED",
          "We couldn't mute the participants. Try again.",
        );
      }

      return noStoreJson({
        ok: true,
        mutedCount: mutedIdentities.length,
        failedCount,
      });
    }

    if (
      parsed.data.action === "mute-participant" ||
      parsed.data.action === "request-unmute"
    ) {
      const identity = parsed.data.identity;

      if (identity === user.id) {
        return apiError(
          400,
          "INVALID_PARTICIPANT",
          "You can't moderate your own microphone. Use the microphone control in your meeting bar.",
        );
      }

      const connected = await roomHasParticipant(roomName, identity);
      if (!connected) {
        return apiError(
          404,
          "PARTICIPANT_NOT_FOUND",
          "That participant has already left the meeting.",
        );
      }

      if (parsed.data.action === "mute-participant") {
        const participant = await muteParticipantMicrophone(roomName, identity);
        await persistMicrophoneModeration(roomName, {
          mute: [identity],
        });

        return noStoreJson({ ok: true, participant });
      }

      const participants = await listRoomParticipantStates(roomName);
      const target = participants.find(
        (participant) => participant.identity === identity,
      );

      if (!target) {
        return apiError(
          404,
          "PARTICIPANT_NOT_FOUND",
          "That participant has already left the meeting.",
        );
      }

      if (target.microphoneEnabled && !target.microphoneModerated) {
        return apiError(
          400,
          "PARTICIPANT_NOT_MUTED",
          "That participant's microphone is already on.",
        );
      }

      const participant = await requestParticipantUnmute(
        roomName,
        identity,
        user.displayName || "The host",
      );
      await persistMicrophoneModeration(roomName, {
        allow: [identity],
      });

      return noStoreJson({ ok: true, participant });
    }

    // remove participant
    if (parsed.data.identity === user.id) {
      return apiError(
        400,
        "INVALID_PARTICIPANT",
        "You can't remove yourself. Use Leave meeting instead.",
      );
    }

    const connected = await roomHasParticipant(roomName, parsed.data.identity);
    if (!connected) {
      return apiError(
        404,
        "PARTICIPANT_NOT_FOUND",
        "That participant has already left the meeting.",
      );
    }

    await removeRoomParticipant(roomName, parsed.data.identity);

    return noStoreJson({
      ok: true,
      removedIdentity: parsed.data.identity,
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
      "[api/moderation] Host action failed:",
      safeLiveKitErrorMessage(error),
    );
    return apiError(
      502,
      "MODERATION_FAILED",
      "We couldn't complete that host action. Try again.",
    );
  }
}

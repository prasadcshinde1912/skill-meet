import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { authorizeRoomCreation } from "@/lib/auth/access";
import { getLiveKitConfig } from "@/lib/env";
import {
  createAvailableInviteCode,
  createMeetingRoom,
  createRoomName,
  safeLiveKitErrorMessage,
} from "@/lib/livekit/server";
import {
  deleteMeetingRecord,
  recordMeeting,
} from "@/lib/meetings/repository";
import { checkRateLimit } from "@/lib/security/rate-limit";
import {
  apiError,
  getClientIdentifier,
  noStoreJson,
  rejectCrossOrigin,
} from "@/lib/security/http";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createMeetingSchema } from "@/lib/validation/meeting";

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
    `rooms:${getClientIdentifier(request)}`,
    8,
    60_000,
  );
  if (!rateLimit.allowed) {
    return apiError(
      429,
      "RATE_LIMITED",
      `Too many meetings created. Try again in ${rateLimit.retryAfterSeconds} seconds.`,
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError(400, "INVALID_JSON", "The request body is not valid JSON.");
  }

  const parsed = createMeetingSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      400,
      "INVALID_INPUT",
      "Please check the meeting details and try again.",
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

  const user = await getCurrentUser();
  const decision = await authorizeRoomCreation({ user });
  if (!decision.allowed) {
    return apiError(
      401,
      "AUTH_REQUIRED",
      "Sign in to create a meeting. You can still join an open meeting as a guest.",
    );
  }

  const authConfigured = isSupabaseConfigured();
  // If accounts are not configured, an "authenticated-only" room would be
  // impossible to join. Keep the existing guest demo open in that case.
  const accessMode = authConfigured ? parsed.data.accessMode : "open";
  // The waiting room needs a verified owner and Supabase persistence. It is
  // intentionally unavailable in the guest-only demo.
  const waitingRoomEnabled = authConfigured
    ? parsed.data.waitingRoomEnabled
    : false;
  const roomName = createRoomName(parsed.data.title);
  let inviteCode: string | null = null;
  let meetingRecorded = false;

  if (user.id) {
    const record = await recordMeeting({
      roomName,
      title: parsed.data.title,
      ownerId: user.id,
      accessMode,
      waitingRoomEnabled,
    });

    if (!record.ok) {
      if (record.reason === "schema-missing") {
        return apiError(
          503,
          "MEETING_STORAGE_NOT_CONFIGURED",
          "Meeting storage isn't set up yet. Apply the Supabase migration from supabase/migrations and try again.",
        );
      }

      if (record.reason === "not-configured") {
        return apiError(
          503,
          "MEETING_STORAGE_NOT_CONFIGURED",
          "Meeting storage isn't configured on this server yet.",
        );
      }

      return apiError(
        502,
        "MEETING_STORAGE_FAILED",
        "We couldn't save the meeting. Please try again.",
      );
    }

    inviteCode = record.inviteCode;
    meetingRecorded = true;
  } else {
    // Guest/demo rooms have no database row, so the active LiveKit rooms are
    // the only persistent store for their short code.
    try {
      inviteCode = await createAvailableInviteCode();
    } catch (error) {
      console.error(
        "[api/rooms] Failed to allocate invite code:",
        safeLiveKitErrorMessage(error),
      );
      return apiError(
        502,
        "INVITE_CODE_UNAVAILABLE",
        "We couldn't prepare this meeting. Please try again.",
      );
    }
  }

  try {
    const room = await createMeetingRoom({
      name: roomName,
      title: parsed.data.title,
      createdBy: user.id,
      accessMode,
      waitingRoomEnabled,
      inviteCode,
    });

    return noStoreJson(
      {
        roomName: room.name,
        inviteCode: room.inviteCode,
        title: room.title,
        accessMode: room.accessMode,
        waitingRoomEnabled: room.waitingRoomEnabled,
        joinPath: `/meeting/${room.name}`,
      },
      { status: 201 },
    );
  } catch (error) {
    if (meetingRecorded) {
      await deleteMeetingRecord(roomName);
    }

    console.error(
      "[api/rooms] Failed to create LiveKit room:",
      safeLiveKitErrorMessage(error),
    );
    return apiError(
      502,
      "ROOM_CREATE_FAILED",
      "We couldn't create the meeting. Please try again.",
    );
  }
}

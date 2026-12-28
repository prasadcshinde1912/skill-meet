import { authorizeRoomAccess } from "@/lib/auth/access";
import { getCurrentUser, guestAuthAvailable } from "@/lib/auth/session";
import { getLiveKitConfig } from "@/lib/env";
import {createParticipantToken} from "@/lib/livekit/server";
import {findMeetingRoom,listRoomParticipantStates} from "@/lib/meetings/video";
import {issueStream,streamEnabled,streamConfigured} from "@/lib/stream/server";
import { confirmJoin, reserveJoin } from "@/lib/meetings/repository";
import { guestIdentity } from "@/lib/security/guest";
import { apiError, noStoreJson, readInput, unavailable } from "@/lib/security/http";
import { joinMeetingSchema } from "@/lib/validation/meeting";

const locked = () => apiError(423, "MEETING_LOCKED", "The host locked this meeting. New participants can't join right now.");
const invalid = () => apiError(403, "WAITING_REQUEST_INVALID", "We couldn't verify your waiting-room request. Try joining again.");

export async function POST(request: Request) {
  const input = await readInput(request, "token", joinMeetingSchema, 10000);
  if ("error" in input) return input.error;
  const config = getLiveKitConfig();
  const stream=streamEnabled();
  if (stream?!streamConfigured():!config) return unavailable();
  const { roomName, participantName, waitingRequestId } = input.data;
  try {
    const room = await findMeetingRoom(roomName);
    if (!room) return apiError(404, "MEETING_NOT_FOUND", "This meeting doesn't exist or has already ended.");
    const user = await getCurrentUser();
    if (user.provider === "unavailable") return unavailable();
    const decision = await authorizeRoomAccess({ room, user });
    if (!decision.allowed) {
      return decision.reason === "auth-required"
        ? apiError(401, "AUTH_REQUIRED", "This meeting is limited to signed-in accounts. Sign in to join.")
        : apiError(403, "NOT_AUTHORIZED", "You don't have permission to join this meeting.");
    }
    const isHost = decision.reason === "owner-access";
    if (room.isLocked && !isHost) return locked();
    if (!user.id && !await guestAuthAvailable()) return unavailable();
    const identity = user.id ?? await guestIdentity(room.id, !waitingRequestId);
    if (!identity) return invalid();
    const details = {
      roomName, title: room.title, participantName,
      isLocked: room.isLocked, waitingRoomEnabled: room.waitingRoomEnabled,
    };
    let muted = false;
    if (decision.reason !== "demo-open-access") {
      const started = Date.now();
      const queuing = room.waitingRoomEnabled && !isHost && !waitingRequestId;
      const connected = queuing ? [] : (await listRoomParticipantStates(roomName)).map(p => p.identity);
      const result = await reserveJoin(room, user.id, identity, input.data, connected);
      switch (result.status) {
        case "pending":
          return noStoreJson({ ...details, status: "waiting", requestId: result.requestId,
            requestSecret: result.requestSecret }, { status: 202 });
        case "locked": return locked();
        case "full": return apiError(409, "MEETING_FULL", "The meeting is full. Try again later.");
        case "queue-full": return apiError(429, "WAITING_ROOM_FULL", "The waiting room is full. Try again in a few minutes.");
        case "rejected": return apiError(403, "WAITING_REJECTED", "The host didn't admit this request.");
        case "cancelled":
        case "expired": return apiError(403, "WAITING_REQUEST_EXPIRED", "Your waiting-room request expired. Try joining again.");
        case "removed": return apiError(403, "NOT_AUTHORIZED", "You can't rejoin this meeting.");
        case "busy": return unavailable();
        case "joined":
          // Never sign against a stale participant snapshot or a nearly
          // expired seat reservation (90s reservation, 60s JWT).
          if (Date.now() - started > 10000) return unavailable();
          muted = result.muted;
          break;
        default: return invalid();
      }
    }
    const grant = stream ? await issueStream(room,identity,participantName,muted) : {provider:"livekit",serverUrl:config!.serverUrl,token:await createParticipantToken({
      roomName, identity, displayName: participantName, canPublishMicrophone: !muted,
    })};
    if (decision.reason !== "demo-open-access" && !await confirmJoin(room, identity, muted)) {
      return unavailable();
    }
    return noStoreJson({
      ...details, ...grant, inviteCode: room.inviteCode,
      identity, accessMode: decision.reason, isHost, role: isHost ? "host" : "participant",
    });
  } catch {
    return unavailable();
  }
}

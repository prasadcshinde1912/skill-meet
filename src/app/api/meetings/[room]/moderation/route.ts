import { isRoomOwner } from "@/lib/auth/access";
import { getCurrentUser } from "@/lib/auth/session";
import {
  findMeetingRoom, listRoomParticipantStates, muteParticipantMicrophone,
  removeRoomParticipant, requestParticipantUnmute,
} from "@/lib/meetings/video";
import {
  decideWaitingRequest, listWaitingRequests, moderate, setRoomLock,
} from "@/lib/meetings/repository";
import { apiError, guardRequest, noStoreJson, readInput, unavailable } from "@/lib/security/http";
import { moderationActionSchema, roomNameSchema } from "@/lib/validation/meeting";

type RouteProps = { params: Promise<{ room: string }> };

async function authorize({ params }: RouteProps) {
  const name = roomNameSchema.safeParse((await params).room);
  if (!name.success) return { error: apiError(400, "INVALID_ROOM", "That meeting code isn't valid.") };
  const user = await getCurrentUser();
  if (!user.id) return { error: apiError(401, "AUTH_REQUIRED", "Sign in to use host controls.") };
  const room = await findMeetingRoom(name.data);
  if (!room) return { error: apiError(404, "MEETING_NOT_FOUND", "This meeting has ended.") };
  if (!isRoomOwner({ room, user })) {
    return { error: apiError(403, "HOST_REQUIRED", "Only the meeting owner can use host controls.") };
  }
  return { room, owner: user.id, displayName: user.displayName };
}

export async function GET(request: Request, props: RouteProps) {
  const blocked = await guardRequest(request, "hostRead");
  if (blocked) return blocked;
  try {
    const auth = await authorize(props);
    if (auth.error) return auth.error;
    const { room, owner } = auth;
    return noStoreJson({
      isHost: true, isLocked: room.isLocked, waitingRoomEnabled: room.waitingRoomEnabled,
      waitingRoomStatus: "ok", waitingRequests: await listWaitingRequests(room.id, owner),
    });
  } catch {
    return unavailable();
  }
}

export async function POST(request: Request, props: RouteProps) {
  const input = await readInput(request, "hostWrite", moderationActionSchema);
  if ("error" in input) return input.error;
  try {
    const auth = await authorize(props);
    if (auth.error) return auth.error;
    const { room, owner, displayName } = auth;
    const command = input.data;
    if (command.action === "lock" || command.action === "unlock") {
      const isLocked = command.action === "lock";
      await setRoomLock(room, owner, isLocked);
      return noStoreJson({ ok: true, isLocked, waitingRoomEnabled: room.waitingRoomEnabled });
    }
    if (command.action === "admit" || command.action === "reject") {
      const admit = command.action === "admit";
      const connected = admit ? (await listRoomParticipantStates(room.name)).map(p => p.identity) : [];
      const result = await decideWaitingRequest(room.id, owner, command.requestId, admit, connected);
      switch (result) {
        case "ok": return noStoreJson({ ok: true });
        case "locked": return apiError(423, "MEETING_LOCKED", "Unlock the meeting to admit participants.");
        case "full": return apiError(409, "MEETING_FULL", "The meeting is full. Try again later.");
        case "denied": return apiError(404, "WAITING_REQUEST_NOT_FOUND", "That waiting-room request is no longer pending.");
        default: return unavailable();
      }
    }

    const participants = await listRoomParticipantStates(room.name);
    const mute = (identity: string) => moderate(room.id, owner, identity, "mute",
      () => muteParticipantMicrophone(room.name, identity));
    if (command.action === "mute-all") {
      // Free Workers allow 50 subrequests. Each mute needs two SQL calls
      // plus LiveKit reads, permission changes, track mutes and a notice.
      // Re-authorize the owner and intersect with live identities on every batch.
      const candidates = participants.filter(p => p.identity !== owner &&
        (!command.remaining || command.remaining.includes(p.identity)));
      const targets = process.env.MEET_CLOUDFLARE === "true" ? candidates.slice(0, 5) : candidates;
      const remaining = candidates.slice(targets.length).map(p => p.identity);
      const results = await Promise.allSettled(targets.map(p => mute(p.identity)));
      const failedCount = results.filter(r => r.status === "rejected").length;
      if (!remaining.length && failedCount && failedCount === targets.length) return unavailable();
      return noStoreJson({ ok: true, mutedCount: targets.length - failedCount, failedCount, remaining });
    }
    const { identity } = command;
    if (identity === owner) return apiError(400, "INVALID_PARTICIPANT", "You can't moderate yourself.");
    const target = participants.find(p => p.identity === identity);
    if (!target) return apiError(404, "PARTICIPANT_NOT_FOUND", "That participant has already left the meeting.");
    if (command.action === "remove") {
      await moderate(room.id, owner, identity, "remove", () => removeRoomParticipant(room.name, identity));
      return noStoreJson({ ok: true, removedIdentity: identity });
    }
    if (command.action === "mute-participant") {
      return noStoreJson({ ok: true, participant: await mute(identity) });
    }
    if (target.microphoneEnabled && !target.microphoneModerated) {
      return apiError(400, "PARTICIPANT_NOT_MUTED", "That participant's microphone is already on.");
    }
    const participant = await moderate(room.id, owner, identity, "unmute",
      () => requestParticipantUnmute(room.name, identity, displayName || "The host"));
    return noStoreJson({ ok: true, participant });
  } catch {
    return unavailable();
  }
}

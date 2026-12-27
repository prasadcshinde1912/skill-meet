import { authorizeRoomAccess } from "@/lib/auth/access";
import { getCurrentUser } from "@/lib/auth/session";
import { findMeetingRoom } from "@/lib/livekit/server";
import { waitingStatus } from "@/lib/meetings/repository";
import { guestIdentity } from "@/lib/security/guest";
import { apiError, noStoreJson, readInput, unavailable } from "@/lib/security/http";
import { waitingRequestCredentialsSchema } from "@/lib/validation/meeting";

const missing = () => apiError(404, "WAITING_REQUEST_NOT_FOUND", "We couldn't find that waiting-room request. It may have expired.");

export async function POST(request: Request) {
  const input = await readInput(request, "waiting", waitingRequestCredentialsSchema);
  if ("error" in input) return input.error;
  try {
    const room = await findMeetingRoom(input.data.roomName);
    if (!room) return apiError(404, "MEETING_NOT_FOUND", "This meeting has ended. Ask the host for a fresh invite link.");
    const user = await getCurrentUser();
    if (user.provider === "unavailable") return unavailable();
    if (!room.waitingRoomEnabled || !(await authorizeRoomAccess({ room, user })).allowed) return missing();
    const identity = user.id ?? await guestIdentity(room.id, false);
    if (!identity) return missing();
    const result = await waitingStatus(room.id, user.id, identity, input.data);
    if (!result) return missing();
    return noStoreJson({
      ...result, roomName: room.name, isLocked: room.isLocked, waitingRoomEnabled: room.waitingRoomEnabled,
    });
  } catch {
    return unavailable();
  }
}

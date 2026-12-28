import { randomUUID } from "node:crypto";
import { getCurrentUser } from "@/lib/auth/session";
import { authorizeRoomCreation } from "@/lib/auth/access";
import { mediaConfigured } from "@/lib/meetings/video";
import { createAvailableInviteCode, createMeetingRoom, createRoomName } from "@/lib/meetings/video";
import { activateMeeting, deleteReservation, recordMeeting } from "@/lib/meetings/repository";
import { apiError, noStoreJson, readInput, unavailable } from "@/lib/security/http";
import { createMeetingSchema } from "@/lib/validation/meeting";

export async function POST(request: Request) {
  const input = await readInput(request, "rooms", createMeetingSchema, 10000);
  if ("error" in input) return input.error;
  if (!mediaConfigured()) return unavailable();
  const id = randomUUID();
  let reservedBy: string | null = null;
  try {
    const user = await getCurrentUser();
    const decision = await authorizeRoomCreation({ user });
    if (!decision.allowed) {
      return apiError(401, "AUTH_REQUIRED", "Sign in to create a meeting.");
    }
    const demo = decision.reason === "demo-open-access";
    const details = {
      id, name: createRoomName(input.data.title), title: input.data.title,
      accessMode: demo ? "open" as const : input.data.accessMode,
      waitingRoomEnabled: !demo && input.data.waitingRoomEnabled,
    };
    let inviteCode: string;
    if (demo) {
      inviteCode = await createAvailableInviteCode();
    } else {
      if (!user.id) return unavailable();
      inviteCode = await recordMeeting({ ...details, createdBy: user.id });
      reservedBy = user.id;
    }
    const room = await createMeetingRoom({ ...details, createdBy: user.id, inviteCode });
    if (!demo) await activateMeeting(room);
    return noStoreJson({
      roomName: room.name, inviteCode, title: room.title, accessMode: room.accessMode,
      waitingRoomEnabled: room.waitingRoomEnabled, joinPath: `/meeting/${room.name}`,
    }, { status: 201 });
  } catch {
    if (reservedBy) await deleteReservation(id, reservedBy).catch(() => {});
    return unavailable();
  }
}

import { z } from "zod";
import { getCurrentUser, guestAuthAvailable } from "@/lib/auth/session";
import { authorizeRoomAccess } from "@/lib/auth/access";
import { guestIdentity } from "@/lib/security/guest";
import {
  apiError,
  noStoreJson,
  readInput,
  unavailable,
} from "@/lib/security/http";
import {
  streamEnabled,
  findStreamRoom,
  renewStream,
} from "@/lib/stream/server";
import { roomNameSchema } from "@/lib/validation/meeting";

const schema = z.strictObject({
  roomName: roomNameSchema,
  streamId: z.string().regex(/^[ug][\w-]{22,43}_[a-f0-9]{16}$/),
});
const denied = () =>
  apiError(403, "REJOIN_REQUIRED", "Return to prejoin for fresh admission.");
export async function POST(request: Request) {
  const input = await readInput(request, "token", schema);
  if ("error" in input) return input.error;
  if (!streamEnabled()) return denied();
  try {
    const room = await findStreamRoom(input.data.roomName);
    const user = await getCurrentUser();
    if (
      !room ||
      !(await authorizeRoomAccess({ room, user })).allowed ||
      (!user.id && !(await guestAuthAvailable()))
    )
      return denied();
    const identity = user.id ?? (await guestIdentity(room.id, false));
    if (!identity) return denied();
    const token = await renewStream(room, identity, input.data.streamId);
    return token ? noStoreJson({ token }) : denied();
  } catch {
    return unavailable();
  }
}

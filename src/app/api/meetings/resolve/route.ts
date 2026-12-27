import { z } from "zod";
import { resolveInviteCode } from "@/lib/meetings/resolve";
import { apiError, noStoreJson, readInput, unavailable } from "@/lib/security/http";
import { inviteCodeSchema } from "@/lib/validation/meeting";

const schema = z.strictObject({ inviteCode: inviteCodeSchema });

export async function POST(request: Request) {
  const input = await readInput(request, "resolve", schema);
  if ("error" in input) return input.error;
  try {
    const roomName = await resolveInviteCode(input.data.inviteCode);
    if (!roomName) {
      return apiError(404, "INVITE_CODE_NOT_FOUND", "We couldn't find a meeting with that invite code. Check the code or ask the host for a fresh link.");
    }
    return noStoreJson({ roomName });
  } catch {
    return unavailable();
  }
}

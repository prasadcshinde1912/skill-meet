import "server-only";

import { getLiveKitConfig } from "@/lib/env";
import { findMeetingRoomByInviteCode } from "@/lib/livekit/server";
import { resolveMeetingInviteCode } from "./repository";

/**
 * Resolve an invite code to the internal room name.
 *
 * Persisted meetings are resolved through the database RPC. Guest/demo rooms
 * that have no attendance record fall back to their LiveKit room metadata.
 * The result is only a room name; all access, lock, waiting-room and ownership
 * checks still happen in the meeting page and token route.
 */
export async function resolveInviteCode(
  inviteCode: string,
): Promise<string | null> {
  const resolved = await resolveMeetingInviteCode(inviteCode);
  if (resolved.status === "ok") return resolved.roomName;

  if (!getLiveKitConfig()) return null;

  const room = await findMeetingRoomByInviteCode(inviteCode);
  return room?.name ?? null;
}

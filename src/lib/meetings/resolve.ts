import "server-only";

import { getLiveKitConfig } from "@/lib/env";
import { findMeetingRoomByInviteCode } from "@/lib/livekit/server";
import { resolveMeetingInviteCode } from "./repository";
import { isLocalDemo } from "@/lib/supabase/meetings";

/**
 * Resolve an invite code to the internal room name.
 *
 * Persisted meetings are resolved through server storage. Guest/demo rooms
 * that have no attendance record fall back to their LiveKit room metadata.
 * The result is only a room name; all access, lock, waiting-room and ownership
 * checks still happen in the meeting page and token route.
 */
export async function resolveInviteCode(
  inviteCode: string,
): Promise<string | null> {
  if (!isLocalDemo()) return resolveMeetingInviteCode(inviteCode);
  if (!getLiveKitConfig()) return null;

  const room = await findMeetingRoomByInviteCode(inviteCode);
  return room?.name ?? null;
}

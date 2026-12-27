import "server-only";

import type { SessionUser } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isLocalDemo } from "@/lib/supabase/meetings";
import type { MeetingAccessMode } from "@/lib/validation/meeting";

/**
 * Room authorization is a separate layer from authentication.
 *
 * The room's access policy and owner id are written to LiveKit room metadata
 * by the server at creation time. A participant cannot change room metadata,
 * so knowing a room name never grants host privileges.
 *
 * Access modes:
 *   open          – anyone with the link may join (guests included)
 *   authenticated – a verified signed-in account is required
 *
 * The owner is always allowed into their own room. Meeting history is stored
 * separately in Supabase with row-level security.
 */

export type AccessControlledRoom = {
  name: string;
  createdBy: string | null;
  accessMode: MeetingAccessMode;
};

export type RoomAccessReason =
  | "owner-access"
  | "open-access"
  | "guest-open-access"
  | "authenticated-access"
  | "auth-required"
  | "not-authorized"
  | "demo-open-access";

export type RoomAccessDecision = {
  allowed: boolean;
  reason: RoomAccessReason;
};

const DENIED: RoomAccessDecision = {
  allowed: false,
  reason: "not-authorized",
};

/**
 * Host privileges require both:
 *   1. a Supabase session verified by `auth.getUser()`, and
 *   2. a room owner id written by this server into LiveKit room metadata.
 *
 * Participant-supplied ids, metadata or a guessed room name never qualify.
 */
export function isRoomOwner(input: {
  room: AccessControlledRoom;
  user: SessionUser;
}): boolean {
  return Boolean(
    isSupabaseConfigured() && input.user.provider === "supabase" &&
    input.user.id && input.user.id === input.room.createdBy,
  );
}

export async function authorizeRoomAccess(input: {
  room: AccessControlledRoom;
  user: SessionUser;
}): Promise<RoomAccessDecision> {
  const { room, user } = input;

  if (!room.name || user.provider === "unavailable") return DENIED;
  if (!room.createdBy || !isSupabaseConfigured()) {
    return isLocalDemo() && !room.createdBy && room.accessMode === "open"
      ? { allowed: true, reason: "demo-open-access" }
      : DENIED;
  }

  // Ownership is verified against the server-written room metadata, not the
  // room id supplied by the browser.
  if (isRoomOwner({ room, user })) {
    return { allowed: true, reason: "owner-access" };
  }

  if (room.accessMode === "open") {
    return {
      allowed: true,
      reason: user.id ? "open-access" : "guest-open-access",
    };
  }

  if (room.accessMode === "authenticated") {
    if (user.id) {
      return { allowed: true, reason: "authenticated-access" };
    }
    return { allowed: false, reason: "auth-required" };
  }

  return DENIED;
}

export async function authorizeRoomCreation(input: {
  user: SessionUser;
}): Promise<RoomAccessDecision> {
  if (isSupabaseConfigured() && input.user.provider === "supabase" && input.user.id) {
    return { allowed: true, reason: "owner-access" };
  }

  if (isLocalDemo()) {
    return { allowed: true, reason: "demo-open-access" };
  }

  return { allowed: false, reason: "auth-required" };
}

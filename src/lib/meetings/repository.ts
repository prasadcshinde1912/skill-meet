import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import type { MeetingRoomDetails } from "@/lib/livekit/server";
import { generateInviteCode } from "@/lib/meetings/invite-code";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { meetingStore } from "@/lib/supabase/meetings";
import {
  roomNameSchema, type JoinMeetingInput, type MeetingAccessMode,
  type WaitingRequestCredentials,
} from "@/lib/validation/meeting";

// History uses the user's verified session and owner-select RLS. Privileged
// operations below use a separate cookie-free, server-only client.
export async function listOwnedMeetings(ownerId: string) {
  const client = await createServerSupabaseClient();
  if (!client) return { status: "not-configured" } as const;
  const { data, error } = await client.from("meetings")
    .select("id, roomName:room_name, inviteCode:invite_code, title, accessMode:access_mode, createdAt:created_at")
    .eq("owner_id", ownerId).order("created_at", { ascending: false }).limit(50);
  if (error) {
    return { status: ["42P01", "42703", "42501", "PGRST204", "PGRST205"].includes(error.code)
      ? "schema-missing" : "unavailable" } as const;
  }
  return { status: "ok", meetings: data } as const;
}

type Creation = {
  id: string; name: string; title: string; createdBy: string;
  accessMode: MeetingAccessMode; waitingRoomEnabled: boolean;
};

export async function recordMeeting(input: Creation) {
  const store = meetingStore();
  for (let i = 0; i < 10; i++) {
    const inviteCode = generateInviteCode();
    const { error } = await store.from("meetings").insert({
      id: input.id, room_name: input.name, title: input.title, owner_id: input.createdBy,
      access_mode: input.accessMode, waiting_room_enabled: input.waitingRoomEnabled,
      invite_code: inviteCode, livekit_sid: null,
    });
    if (!error) return inviteCode;
    if (error.code !== "23505" || !error.message.includes("invite_code")) break;
  }
  throw new Error("Meeting reservation failed");
}

export async function activateMeeting(room: MeetingRoomDetails) {
  const { error } = await meetingStore().from("meetings").update({ livekit_sid: room.sid })
    .eq("id", room.id).eq("owner_id", room.createdBy).eq("room_name", room.name)
    .is("livekit_sid", null).select("id").single();
  if (error) throw new Error("Meeting activation failed");
}

export async function deleteReservation(id: string, ownerId: string) {
  const { error } = await meetingStore().from("meetings").delete()
    .eq("id", id).eq("owner_id", ownerId).is("livekit_sid", null);
  if (error) console.warn("[meetings] Failed to release room reservation");
}

export async function resolveMeetingInviteCode(code: string) {
  const { data, error } = await meetingStore().from("meetings").select("room_name")
    .eq("invite_code", code).not("livekit_sid", "is", null).maybeSingle();
  if (error) throw new Error("Invite lookup failed");
  return data ? roomNameSchema.parse(data.room_name) : null;
}

export async function loadRoomLock(room: MeetingRoomDetails): Promise<boolean | null> {
  const { data, error } = await meetingStore().from("meetings")
    .select("is_locked,title").eq("id", room.id).eq("livekit_sid", room.sid)
    .eq("room_name", room.name).eq("owner_id", room.createdBy)
    .eq("invite_code", room.inviteCode).eq("access_mode", room.accessMode)
    .eq("waiting_room_enabled", room.waitingRoomEnabled).maybeSingle();
  if (error) throw new Error("Room lookup failed");
  return data?.title === room.title && typeof data.is_locked === "boolean" ? data.is_locked : null;
}

export async function setRoomLock(room: MeetingRoomDetails, ownerId: string, locked: boolean) {
  const { error } = await meetingStore().from("meetings")
    .update({ is_locked: locked, updated_at: new Date().toISOString() })
    .eq("id", room.id).eq("livekit_sid", room.sid).eq("owner_id", ownerId).select("id").single();
  if (error) throw new Error("Lock failed");
}

async function rpc(name: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await meetingStore().rpc(name, args);
  if (error) throw new Error("Meeting operation failed");
  return data;
}

const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const joinResult = z.discriminatedUnion("status", [
  z.object({ status: z.literal("joined"), muted: z.boolean() }),
  z.object({ status: z.literal("pending"), requestId: z.uuid() }),
  z.object({ status: z.enum(["locked", "denied", "removed", "busy", "full", "queue-full", "expired", "cancelled", "rejected"]) }),
]);

export async function reserveJoin(
  room: MeetingRoomDetails, actor: string | null, identity: string,
  input: JoinMeetingInput, connected: string[],
) {
  const secret = input.waitingRequestSecret ?? randomBytes(32).toString("hex");
  const result = joinResult.parse(await rpc("meet_join", {
    p_id: room.id, p_sid: room.sid, p_actor: actor, p_identity: identity,
    p_name: input.participantName, p_request: input.waitingRequestId ?? null,
    p_hash: hash(secret), p_connected: connected,
  }));
  return result.status === "pending" ? { ...result, requestSecret: secret } : result;
}

export async function confirmJoin(room: MeetingRoomDetails, identity: string, muted: boolean) {
  return await rpc("meet_confirm", {
    p_id: room.id, p_sid: room.sid, p_identity: identity, p_muted: muted,
  }) === true;
}

export async function waitingStatus(
  id: string, actor: string | null, identity: string, input: WaitingRequestCredentials,
) {
  const result = await rpc("meet_status", {
    p_id: id, p_actor: actor, p_identity: identity,
    p_request: input.requestId, p_hash: hash(input.requestSecret),
  });
  return z.object({
    displayName: z.string(),
    status: z.enum(["pending", "admitted", "rejected", "expired", "locked", "cancelled"]),
  }).nullable().parse(result);
}

export async function listWaitingRequests(id: string, owner: string) {
  return z.array(z.object({
    id: z.uuid(), displayName: z.string(), createdAt: z.string(),
  })).parse(await rpc("meet_waiters", { p_id: id, p_owner: owner }));
}

export async function decideWaitingRequest(
  id: string, owner: string, request: string, admit: boolean, connected: string[],
) {
  return rpc("meet_decide", {
    p_id: id, p_owner: owner, p_request: request, p_admit: admit, p_connected: connected,
  });
}

export async function moderate<T>(
  id: string, owner: string, identity: string, action: "mute" | "remove" | "unmute",
  apply: () => Promise<T>,
) {
  const args = { p_id: id, p_owner: owner, p_identity: identity, p_operation: randomUUID() };
  const change = async (p_action: string) => {
    if (await rpc("meet_moderate", { ...args, p_action }) !== true) {
      throw new Error("Moderation unavailable");
    }
  };
  await change(action);
  let applied = false;
  try {
    const result = await apply();
    applied = true;
    return result;
  } finally {
    await change(applied && action === "unmute" ? "allow" : "finish");
  }
}

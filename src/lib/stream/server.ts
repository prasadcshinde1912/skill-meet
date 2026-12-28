import "server-only";
import { randomBytes } from "node:crypto";
import { StreamClient } from "@stream-io/node-sdk";
import { z } from "zod";
import { CALL_TYPE, STREAM_ROLE, streamIdentity } from "./identity";
import { meetingStore } from "@/lib/supabase/meetings";
import type { MeetingRoomDetails } from "@/lib/livekit/server";
import {
  inviteCodeSchema,
  meetingAccessModeSchema,
  roomNameSchema,
} from "@/lib/validation/meeting";

export function streamEnabled() {
  return (
    process.env.MEET_VIDEO_PROVIDER === "stream" ||
    (process.env.MEET_VIDEO_PROVIDER !== "livekit" &&
      Boolean(
        process.env.NEXT_PUBLIC_STREAM_API_KEY || process.env.STREAM_API_SECRET,
      ))
  );
}
export function streamConfigured() {
  return (
    !!process.env.NEXT_PUBLIC_STREAM_API_KEY?.trim() &&
    !!process.env.STREAM_API_SECRET?.trim()
  );
}
function client() {
  if (!streamConfigured()) throw Error("Stream unavailable");
  return new StreamClient(
    process.env.NEXT_PUBLIC_STREAM_API_KEY!,
    process.env.STREAM_API_SECRET!,
    { timeout: 8000 },
  );
}
const callFor = (name: string) =>
  client().video.call(CALL_TYPE, roomNameSchema.parse(name));
const allowed = [
  "join-call",
  "read-call",
  "send-audio",
  "send-video",
  "screenshare",
  "send-event",
];
export function checkPolicy(
  grants: Record<string, string[]>,
  auth: boolean,
  permissions: boolean,
) {
  if (
    auth !== false ||
    permissions !== false ||
    ["user", "anonymous", "guest", STREAM_ROLE].some(
      (r) => grants[r]?.length,
    ) ||
    !allowed.every((p) => grants.call_member?.includes(p)) ||
    grants.call_member.some((p) => !allowed.includes(p))
  )
    throw Error("Unsafe Stream configuration");
}
async function checkStream(c: StreamClient) {
  const [{ app }, { grants }] = await Promise.all([
    c.getApp(),
    c.video.getCallType({ name: CALL_TYPE }),
  ]);
  checkPolicy(grants, app.disable_auth_checks, app.disable_permissions_checks);
}
function verifyCall(
  call: Awaited<ReturnType<ReturnType<typeof callFor>["get"]>>["call"],
  id: string,
) {
  const limits = call.settings.limits;
  if (
    call.ended_at ||
    call.custom.meeting !== id ||
    call.created_by.id !== "service-" + id ||
    limits.max_participants !== 25 ||
    limits.max_participants_exclude_owner ||
    limits.max_participants_exclude_roles?.length
  )
    throw Error("Invalid Stream call");
  return "stream:" + call.cid + ":" + new Date(call.created_at).toISOString();
}
export async function createStreamRoom(
  input: Omit<
    MeetingRoomDetails,
    "sid" | "numParticipants" | "createdAt" | "isLocked"
  >,
) {
  if (!input.createdBy) throw Error("Storage required");
  const c = client();
  await checkStream(c);
  const { created, call } = await c.video.call(CALL_TYPE, input.name).create({
    data: {
      created_by: { id: "service-" + input.id, role: STREAM_ROLE },
      custom: { meeting: input.id },
      settings_override: {
        limits: { max_participants: 25, max_participants_exclude_owner: false },
      },
    },
  });
  if (!created) throw Error("Duplicate room");
  return {
    ...input,
    sid: verifyCall(call, input.id),
    numParticipants: 0,
    createdAt: new Date(call.created_at).toISOString(),
    isLocked: false,
  };
}
const stored = z.object({
  id: z.uuid(),
  owner_id: z.uuid(),
  title: z.string(),
  invite_code: inviteCodeSchema,
  access_mode: meetingAccessModeSchema,
  waiting_room_enabled: z.boolean(),
  is_locked: z.boolean(),
  livekit_sid: z.string().startsWith("stream:"),
});
export async function findStreamRoom(
  name: string,
): Promise<MeetingRoomDetails | null> {
  const { data, error } = await meetingStore()
    .from("meetings")
    .select(
      "id,owner_id,title,invite_code,access_mode,waiting_room_enabled,is_locked,livekit_sid",
    )
    .eq("room_name", name)
    .maybeSingle();
  if (error) throw Error("Storage unavailable");
  if (!data) return null;
  const row = stored.parse(data);
  const { call } = await callFor(name).get();
  const sid = verifyCall(call, row.id);
  if (sid !== row.livekit_sid) return null;
  return {
    id: row.id,
    sid,
    name,
    createdBy: row.owner_id,
    createdAt: new Date(call.created_at).toISOString(),
    title: row.title,
    inviteCode: row.invite_code,
    accessMode: row.access_mode,
    waitingRoomEnabled: row.waiting_room_enabled,
    isLocked: row.is_locked,
    numParticipants: call.session?.participants?.length ?? 0,
  };
}
export async function streamParticipants(name: string) {
  const call = callFor(name);
  const {
    call: { session },
  } = await call.get();
  if (!session || session.ended_at) return [];
  const count = Object.values(session.participants_count_by_role ?? {}).reduce(
    (a, b) => a + b,
    0,
  );
  // Stream may omit per-role counts even when it returns the active roster.
  // Never discard connected users because the role counters lag behind.
  const participants = session.participants;
  if (
    participants.length < count ||
    participants.length > 25 ||
    session.anonymous_participant_count
  )
    throw Error("Incomplete participant list");
  return participants.map((p) => ({
    identity: streamIdentity(p.user.id),
    streamId: p.user.id,
    microphoneEnabled: false,
    microphoneModerated: false,
  }));
}
export async function issueStream(
  room: MeetingRoomDetails,
  identity: string,
  name: string,
  muted: boolean,
) {
  const c = client();
  await checkStream(c);
  const guest = identity.startsWith("guest_");
  const raw = guest ? identity.slice(6) : identity.replaceAll("-", "");
  const user_id =
    (guest ? "g" : "u") +
    Buffer.from(raw, "hex").toString("base64url") +
    "_" +
    randomBytes(8).toString("hex");
  if (streamIdentity(user_id) !== identity) throw Error("Invalid identity");
  const call = c.video.call(CALL_TYPE, room.name);
  await c.upsertUsers([{ id: user_id, name, role: STREAM_ROLE }]);
  await call.updateCallMembers({
    update_members: [{ user_id, role: "call_member" }],
  });
  if (muted)
    await call.updateUserPermissions({
      user_id,
      revoke_permissions: ["send-audio"],
    });
  return {
    provider: "stream" as const,
    streamId: user_id,
    token: c.generateUserToken({ user_id, validity_in_seconds: 60 }),
  };
}
export async function renewStream(
  room: MeetingRoomDetails,
  identity: string,
  user_id: string,
) {
  if (
    streamIdentity(user_id) !== identity ||
    (room.isLocked && identity !== room.createdBy)
  )
    return null;
  const c = client();
  await checkStream(c);
  const connected = await streamParticipants(room.name);
  if (!connected.some((p) => p.streamId === user_id)) return null;
  const { data, error } = await meetingStore()
    .from("meeting_participants")
    .select("removed,operation")
    .eq("meeting_id", room.id)
    .eq("identity", identity)
    .single();
  if (error || data?.removed !== false || data.operation !== null) return null;
  return c.generateUserToken({ user_id, validity_in_seconds: 60 });
}
export async function controlStream(
  name: string,
  identity: string,
  action: "remove" | "mute" | "unmute",
) {
  const call = callFor(name);
  const active = (await streamParticipants(name)).filter(
    (p) => p.identity === identity,
  );
  if (!active.length) throw Error("Participant left");
  for (const { streamId: user_id } of active) {
    if (action === "remove") {
      await call.blockUser({ user_id });
      await call.updateCallMembers({ remove_members: [user_id] });
    } else {
      await call.updateUserPermissions({
        user_id,
        ...(action === "mute"
          ? { revoke_permissions: ["send-audio"] }
          : { grant_permissions: ["send-audio"] }),
      });
      // Revocation stops the published track and prevents republishing.
      if (action === "unmute")
        await call.sendCallEvent({
          user_id: (await call.get()).call.created_by.id,
          custom: { type: "unmute-request", target: user_id },
        });
    }
  }
  return {
    identity,
    microphoneEnabled: false,
    microphoneModerated: action === "mute",
  };
}

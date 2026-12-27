import "server-only";

import { randomBytes } from "node:crypto";
import {
  AccessToken,
  DataPacket_Kind,
  RoomServiceClient,
  TrackSource,
  type ParticipantInfo,
  type ParticipantPermission,
  type Room,
} from "livekit-server-sdk";
import { z } from "zod";
import {
  getLiveKitConfig,
  type LiveKitConfig,
} from "@/lib/env";
import { generateInviteCode } from "@/lib/meetings/invite-code";
import { loadRoomLock } from "@/lib/meetings/repository";
import { isLocalDemo } from "@/lib/supabase/meetings";
import {
  encodeMeetingModerationMessage,
  MEETING_MODERATION_TOPIC,
  MICROPHONE_MODERATION_ALLOWED,
  MICROPHONE_MODERATION_ATTRIBUTE,
  MICROPHONE_MODERATION_MUTED,
} from "@/lib/meetings/moderation";
import {
  createMeetingSchema,
  INVITE_CODE_PATTERN,
  meetingAccessModeSchema,
  ROOM_NAME_PATTERN,
  type MeetingAccessMode,
} from "@/lib/validation/meeting";

export type MeetingRoomDetails = {
  name: string;
  title: string;
  id: string;
  sid: string;
  createdAt: string;
  createdBy: string | null;
  accessMode: MeetingAccessMode;
  waitingRoomEnabled: boolean;
  isLocked: boolean;
  inviteCode: string;
  numParticipants: number;
};

export type RoomParticipantState = {
  identity: string;
  name: string;
  microphoneEnabled: boolean;
  cameraEnabled: boolean;
  screenShareEnabled: boolean;
  microphoneModerated: boolean;
};

// Immutable creation record. Mutable controls live only in PostgreSQL.
const roomMetadataSchema = z.strictObject({
  app: z.literal("skillswaps-meet"),
  id: z.uuid(),
  title: createMeetingSchema.shape.title,
  createdBy: z.uuid().nullable(),
  createdAt: z.iso.datetime(),
  accessMode: meetingAccessModeSchema,
  waitingRoomEnabled: z.boolean(),
  inviteCode: z.string().regex(INVITE_CODE_PATTERN),
});

const ALL_PUBLISH_SOURCES: TrackSource[] = [
  TrackSource.CAMERA,
  TrackSource.MICROPHONE,
  TrackSource.SCREEN_SHARE,
  TrackSource.SCREEN_SHARE_AUDIO,
];

const MODERATED_PUBLISH_SOURCES: TrackSource[] = [
  TrackSource.CAMERA,
  TrackSource.SCREEN_SHARE,
  TrackSource.SCREEN_SHARE_AUDIO,
];

function buildPermission(
  participant: ParticipantInfo,
  canPublishMicrophone: boolean,
): Partial<ParticipantPermission> {
  const current = participant.permission;
  return {
    canSubscribe: current?.canSubscribe ?? true,
    canPublish: current?.canPublish ?? true,
    canPublishData: current?.canPublishData ?? true,
    canPublishSources: canPublishMicrophone
      ? ALL_PUBLISH_SOURCES
      : MODERATED_PUBLISH_SOURCES,
    hidden: current?.hidden ?? false,
    recorder: current?.recorder ?? false,
    canUpdateMetadata: false,
    agent: current?.agent ?? false,
    canSubscribeMetrics: current?.canSubscribeMetrics ?? false,
    canManageAgentSession: current?.canManageAgentSession ?? false,
  };
}

function hasPublishedSource(
  participant: ParticipantInfo,
  source: TrackSource,
): boolean {
  return Boolean(
    participant.tracks?.some(
      (track) => track.source === source && !track.muted,
    ),
  );
}

function isMicrophoneModerated(participant: ParticipantInfo): boolean {
  if (
    participant.attributes?.[MICROPHONE_MODERATION_ATTRIBUTE] ===
    MICROPHONE_MODERATION_MUTED
  ) {
    return true;
  }

  const permission = participant.permission;
  if (!permission?.canPublish) return false;

  const sources = permission.canPublishSources ?? [];
  // An empty list means "all sources" in LiveKit. A non-empty list that omits
  // the microphone is the durable, server-written mute state.
  return sources.length > 0 && !sources.includes(TrackSource.MICROPHONE);
}

function toParticipantState(
  participant: ParticipantInfo,
): RoomParticipantState {
  return {
    identity: participant.identity,
    name: participant.name || participant.identity,
    microphoneEnabled:
      hasPublishedSource(participant, TrackSource.MICROPHONE) &&
      !isMicrophoneModerated(participant),
    cameraEnabled: hasPublishedSource(participant, TrackSource.CAMERA),
    screenShareEnabled:
      hasPublishedSource(participant, TrackSource.SCREEN_SHARE) ||
      hasPublishedSource(participant, TrackSource.SCREEN_SHARE_AUDIO),
    microphoneModerated: isMicrophoneModerated(participant),
  };
}

export class LiveKitNotConfiguredError extends Error {
  constructor() {
    super("LiveKit is not configured.");
    this.name = "LiveKitNotConfiguredError";
  }
}

function requireConfig(): LiveKitConfig {
  const config = getLiveKitConfig();
  if (!config) throw new LiveKitNotConfiguredError();
  return config;
}

function roomService(config: LiveKitConfig): RoomServiceClient {
  return new RoomServiceClient(config.apiUrl, config.apiKey, config.apiSecret, { requestTimeout: 6 });
}

// SDK errors can include request URLs, headers, JWTs and participant data.
export function safeLiveKitErrorMessage(error: unknown): string {
  return error instanceof LiveKitNotConfiguredError ? "not configured" : "provider operation failed";
}

function parseRoomMetadata(room: Room): MeetingRoomDetails | null {
  if (!room.sid || room.maxParticipants !== 25 || !ROOM_NAME_PATTERN.test(room.name)) return null;
  try {
    const parsed = roomMetadataSchema.safeParse(JSON.parse(room.metadata));
    if (!parsed.success) return null;
    const metadata = parsed.data;
    if (isLocalDemo()) {
      if (metadata.createdBy || metadata.accessMode !== "open" || metadata.waitingRoomEnabled) return null;
    } else if (!metadata.createdBy) return null;
    return {
      ...metadata,
      name: room.name,
      sid: room.sid,
      numParticipants: room.numParticipants,
      isLocked: false,
    };
  } catch {
    return null;
  }
}

/**
 * Turn a human-readable title into a URL-safe, unguessable room name.
 * Example: "Weekly sync" -> "ssm-weekly-sync-9f3a1c2b"
 */
export function createRoomName(title: string): string {
  const slug = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 27)
    .replace(/-+$/g, "");

  const suffix = randomBytes(16).toString("hex");
  const base = slug.length >= 2 ? slug : "meeting";
  const name = `ssm-${base}-${suffix}`;

  // Safety net: our generator should always produce a valid room name.
  if (!ROOM_NAME_PATTERN.test(name)) {
    return `ssm-meeting-${suffix}`;
  }

  return name;
}

export async function createMeetingRoom(input: {
  id: string;
  name: string;
  title: string;
  createdBy: string | null;
  accessMode: MeetingAccessMode;
  waitingRoomEnabled: boolean;
  inviteCode: string;
}): Promise<MeetingRoomDetails> {
  const config = requireConfig();
  const metadata = JSON.stringify({
    app: "skillswaps-meet",
    id: input.id,
    title: input.title,
    createdBy: input.createdBy,
    createdAt: new Date().toISOString(),
    accessMode: input.accessMode,
    waitingRoomEnabled: input.waitingRoomEnabled,
    inviteCode: input.inviteCode,
  });

  const room = await roomService(config).createRoom({
    name: input.name,
    emptyTimeout: 15 * 60,
    maxParticipants: 25,
    metadata,
  });

  // CreateRoom can return an existing room on collision.
  const details = parseRoomMetadata(room);
  if (!details || room.name !== input.name || room.metadata !== metadata) {
    throw new Error("Room creation conflict");
  }
  return details;
}

/** Look up an active room by name. Returns null when it does not exist. */
export async function findMeetingRoom(
  name: string,
): Promise<MeetingRoomDetails | null> {
  const config = requireConfig();
  const rooms = await roomService(config).listRooms([name]);
  const room = rooms.find((candidate) => candidate.name === name);
  if (!room) return null;

  const details = parseRoomMetadata(room);
  if (!details || isLocalDemo()) return details;
  const locked = await loadRoomLock(details);
  return locked === null ? null : { ...details, isLocked: locked };
}

/**
 * Resolve a short invite code stored in LiveKit room metadata. This supports
 * demo/guest-only rooms that have no Supabase meeting row; persisted meetings
 * are resolved through the database first.
 */
export async function findMeetingRoomByInviteCode(
  inviteCode: string,
): Promise<MeetingRoomDetails | null> {
  const config = requireConfig();
  const normalized = inviteCode.trim().toUpperCase();
  const rooms = await roomService(config).listRooms();

  for (const room of rooms) {
    const metadata = parseRoomMetadata(room);
    if (metadata?.inviteCode === normalized) return metadata;
  }

  return null;
}

/**
 * Allocate a code that is not already used by an active LiveKit room. Used
 * only when a meeting has no database row (guest/demo mode); persisted rooms
 * rely on the database UNIQUE constraint and insert retry instead.
 */
export async function createAvailableInviteCode(): Promise<string> {
  const config = requireConfig();
  const rooms = await roomService(config).listRooms();
  const used = new Set<string>();

  for (const room of rooms) {
    const metadata = parseRoomMetadata(room);
    if (metadata) used.add(metadata.inviteCode);
  }

  for (let attempt = 0; attempt < 20; attempt += 1) {
    const candidate = generateInviteCode();
    if (!used.has(candidate)) return candidate;
  }

  throw new Error("Could not allocate a unique invite code.");
}

/**
 * Disconnect and request revocation including tokens issued this second.
 * Provider support for revocation is required to invalidate existing JWTs.
 */
export async function removeRoomParticipant(
  name: string,
  identity: string,
): Promise<void> {
  const config = requireConfig();
  await roomService(config).removeParticipant(name, identity, {
    revokeTokenTs: BigInt(Math.floor(Date.now() / 1000) + 1),
  });
}

/** Current microphone/camera/screen state for every connected participant. */
export async function listRoomParticipantStates(
  name: string,
): Promise<RoomParticipantState[]> {
  const config = requireConfig();
  const participants = await roomService(config).listParticipants(name);
  return participants.map(toParticipantState);
}

/**
 * Server-side microphone mute. Revoking the microphone publish source is
 * persistent for the connected participant: LiveKit unpublishes their existing
 * microphone track and rejects new microphone publications until a trusted
 * host restores permission. The participant is notified so the UI can explain
 * why their microphone is unavailable.
 */
export async function muteParticipantMicrophone(
  name: string,
  identity: string,
): Promise<RoomParticipantState> {
  const config = requireConfig();
  const service = roomService(config);
  const participant = await service.getParticipant(name, identity);

  const updated = await service.updateParticipant(name, identity, {
    attributes: {
      ...(participant.attributes ?? {}),
      [MICROPHONE_MODERATION_ATTRIBUTE]: MICROPHONE_MODERATION_MUTED,
    },
    permission: buildPermission(participant, false),
  });

  // Permission updates unpublish disallowed sources. Explicitly mute any
  // microphone track that was still live so audio stops immediately even if a
  // client applies the permission event slowly.
  for (const track of participant.tracks ?? []) {
    if (track.source !== TrackSource.MICROPHONE || track.muted) continue;
    try {
      await service.mutePublishedTrack(name, identity, track.sid, true);
    } catch (error) {
      console.warn(
        "[livekit] Failed to mute microphone track:",
        safeLiveKitErrorMessage(error),
      );
    }
  }

  try {
    await service.sendData(
      name,
      encodeMeetingModerationMessage({
        type: "microphone-muted",
        roomName: name,
        at: Date.now(),
      }),
      DataPacket_Kind.RELIABLE,
      {
        destinationIdentities: [identity],
        topic: MEETING_MODERATION_TOPIC,
      },
    );
  } catch (error) {
    // The mute still applies even if the notice could not be delivered.
    console.warn(
      "[livekit] Failed to send microphone notice:",
      safeLiveKitErrorMessage(error),
    );
  }

  return {
    ...toParticipantState(updated),
    microphoneEnabled: false,
    microphoneModerated: true,
  };
}

/**
 * Restore microphone publish permission and ask the participant to unmute.
 * The server never force-enables the track: the guest receives a notification
 * and must choose to turn their own microphone on.
 */
export async function requestParticipantUnmute(
  name: string,
  identity: string,
  requestedBy: string,
): Promise<RoomParticipantState> {
  const config = requireConfig();
  const service = roomService(config);
  const participant = await service.getParticipant(name, identity);

  const updated = await service.updateParticipant(name, identity, {
    attributes: {
      ...(participant.attributes ?? {}),
      [MICROPHONE_MODERATION_ATTRIBUTE]: MICROPHONE_MODERATION_ALLOWED,
    },
    permission: buildPermission(participant, true),
  });

  await service.sendData(
    name,
    encodeMeetingModerationMessage({
      type: "unmute-request",
      roomName: name,
      requestedBy,
      at: Date.now(),
    }),
    DataPacket_Kind.RELIABLE,
    {
      destinationIdentities: [identity],
      topic: MEETING_MODERATION_TOPIC,
    },
  );

  return toParticipantState(updated);
}

/**
 * Mint a short-lived participant token scoped to a single room.
 * No room-admin or room-create grants are issued to meeting participants.
 *
 * When the trusted room state says the identity is host-muted, microphone is
 * omitted from the publish sources. The participant can still use camera,
 * screen share and chat, but cannot re-enable audio with a fresh token.
 */
export async function createParticipantToken(input: {
  roomName: string;
  identity: string;
  displayName: string;
  canPublishMicrophone: boolean;
}): Promise<string> {
  const config = requireConfig();
  const canPublishMicrophone = input.canPublishMicrophone === true;

  const token = new AccessToken(config.apiKey, config.apiSecret, {
    identity: input.identity,
    name: input.displayName,
    ttl: 60,
    metadata: JSON.stringify({
      app: "skillswaps-meet",
      role: "participant",
    }),
    // Carry the host-mute reason into the session so the participant (and the
    // host's panel) can explain why the microphone is unavailable immediately
    // on join, not only after the first permission event.
    ...(canPublishMicrophone
      ? {}
      : {
          attributes: {
            [MICROPHONE_MODERATION_ATTRIBUTE]: MICROPHONE_MODERATION_MUTED,
          },
        }),
  });

  token.addGrant({
    roomJoin: true,
    room: input.roomName,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
    canUpdateOwnMetadata: false,
    ...(canPublishMicrophone
      ? {}
      : {
          canPublishSources: MODERATED_PUBLISH_SOURCES,
        }),
  });

  return token.toJwt();
}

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
import {
  encodeMeetingModerationMessage,
  MEETING_MODERATION_TOPIC,
  MICROPHONE_MODERATION_ALLOWED,
  MICROPHONE_MODERATION_ATTRIBUTE,
  MICROPHONE_MODERATION_MUTED,
} from "@/lib/meetings/moderation";
import {
  inviteCodeSchema,
  meetingAccessModeSchema,
  MEETING_TITLE_MAX_LENGTH,
  ROOM_NAME_PATTERN,
  type MeetingAccessMode,
} from "@/lib/validation/meeting";

export type MeetingRoomDetails = {
  name: string;
  title: string;
  createdAt: string | null;
  createdBy: string | null;
  accessMode: MeetingAccessMode;
  waitingRoomEnabled: boolean;
  isLocked: boolean;
  inviteCode: string | null;
  numParticipants: number;
  microphoneMutedIdentities: string[];
};

export type RoomParticipantState = {
  identity: string;
  name: string;
  microphoneEnabled: boolean;
  cameraEnabled: boolean;
  screenShareEnabled: boolean;
  microphoneModerated: boolean;
};

const MAX_MODERATED_IDENTITIES = 100;

const roomMetadataSchema = z.object({
  app: z.literal("skillswaps-meet"),
  title: z.string().min(1).max(MEETING_TITLE_MAX_LENGTH),
  createdBy: z.string().max(120).optional(),
  createdAt: z.string().optional(),
  accessMode: meetingAccessModeSchema.optional(),
  waitingRoomEnabled: z.boolean().optional(),
  isLocked: z.boolean().optional(),
  inviteCode: inviteCodeSchema.optional(),
  microphoneMutedIdentities: z
    .array(z.string().trim().min(1).max(120))
    .max(MAX_MODERATED_IDENTITIES)
    .optional(),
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

function normalizeIdentityList(identities: string[]): string[] {
  return Array.from(
    new Set(identities.map((identity) => identity.trim()).filter(Boolean)),
  ).slice(0, MAX_MODERATED_IDENTITIES);
}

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
    canUpdateMetadata: current?.canUpdateMetadata ?? true,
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
  return new RoomServiceClient(config.apiUrl, config.apiKey, config.apiSecret);
}

const MAX_LOGGED_ERROR_LENGTH = 500;

function redact(value: string, secrets: string[]): string {
  let result = value;
  for (const secret of secrets) {
    if (secret.length < 4) continue;
    result = result.split(secret).join("[redacted]");
  }
  return result;
}

/**
 * Format an error for server logs without leaking API credentials or control
 * characters. The returned string is safe to log and is never sent to clients.
 */
export function safeLiveKitErrorMessage(error: unknown): string {
  const config = getLiveKitConfig();
  const raw =
    error instanceof Error
      ? `${error.name}: ${error.message}`
      : typeof error === "string"
        ? error
        : "unknown error";

  const secrets = config ? [config.apiKey, config.apiSecret] : [];
  const sanitized = redact(raw, secrets)
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .trim()
    .slice(0, MAX_LOGGED_ERROR_LENGTH);

  return sanitized || "unknown error";
}

function parseRoomMetadata(room: Room, fallbackTitle: string) {
  const fallback = {
    title: fallbackTitle,
    createdBy: null,
    createdAt: null,
    accessMode: "open" as MeetingAccessMode,
    waitingRoomEnabled: false,
    isLocked: false,
    inviteCode: null as string | null,
    microphoneMutedIdentities: [] as string[],
  };

  if (!room.metadata) return fallback;

  try {
    const parsed = roomMetadataSchema.safeParse(JSON.parse(room.metadata));
    if (!parsed.success) return fallback;

    return {
      title: parsed.data.title,
      createdBy: parsed.data.createdBy ?? null,
      createdAt: parsed.data.createdAt ?? null,
      // Rooms created before access modes existed are treated as open, which
      // matches their original invite-link behavior.
      accessMode: parsed.data.accessMode ?? ("open" as MeetingAccessMode),
      // Legacy rooms predate host moderation and keep their original
      // immediate-join behavior until a host explicitly opts in.
      waitingRoomEnabled: parsed.data.waitingRoomEnabled ?? false,
      isLocked: parsed.data.isLocked ?? false,
      inviteCode: parsed.data.inviteCode ?? null,
      microphoneMutedIdentities: normalizeIdentityList(
        parsed.data.microphoneMutedIdentities ?? [],
      ),
    };
  } catch {
    return fallback;
  }
}

function toMeetingRoomDetails(
  room: Room,
  metadata: ReturnType<typeof parseRoomMetadata>,
): MeetingRoomDetails {
  return {
    name: room.name,
    title: metadata.title,
    createdAt: metadata.createdAt,
    createdBy: metadata.createdBy,
    accessMode: metadata.accessMode,
    waitingRoomEnabled: metadata.waitingRoomEnabled,
    isLocked: metadata.isLocked,
    inviteCode: metadata.inviteCode,
    numParticipants: room.numParticipants ?? 0,
    microphoneMutedIdentities: metadata.microphoneMutedIdentities,
  };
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
    .slice(0, 36)
    .replace(/-+$/g, "");

  const suffix = randomBytes(5).toString("hex");
  const base = slug.length >= 2 ? slug : "meeting";
  const name = `ssm-${base}-${suffix}`;

  // Safety net: our generator should always produce a valid room name.
  if (!ROOM_NAME_PATTERN.test(name)) {
    return `ssm-meeting-${suffix}`;
  }

  return name;
}

export async function createMeetingRoom(input: {
  name: string;
  title: string;
  createdBy: string | null;
  accessMode: MeetingAccessMode;
  waitingRoomEnabled: boolean;
  inviteCode: string | null;
}): Promise<MeetingRoomDetails> {
  const config = requireConfig();
  const now = new Date().toISOString();

  const room = await roomService(config).createRoom({
    name: input.name,
    emptyTimeout: 15 * 60,
    maxParticipants: 25,
    metadata: JSON.stringify({
      app: "skillswaps-meet",
      title: input.title,
      createdBy: input.createdBy ?? undefined,
      createdAt: now,
      accessMode: input.accessMode,
      waitingRoomEnabled: input.waitingRoomEnabled,
      isLocked: false,
      inviteCode: input.inviteCode ?? undefined,
      microphoneMutedIdentities: [],
    }),
  });

  const metadata = parseRoomMetadata(room, input.title);

  return toMeetingRoomDetails(room, metadata);
}

/** Look up an active room by name. Returns null when it does not exist. */
export async function findMeetingRoom(
  name: string,
): Promise<MeetingRoomDetails | null> {
  const config = requireConfig();
  const rooms = await roomService(config).listRooms([name]);
  const room = rooms.find((candidate) => candidate.name === name);
  if (!room) return null;

  const metadata = parseRoomMetadata(room, name);

  return toMeetingRoomDetails(room, metadata);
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
    const metadata = parseRoomMetadata(room, room.name);
    if (metadata.inviteCode === normalized) {
      return toMeetingRoomDetails(room, metadata);
    }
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
    const metadata = parseRoomMetadata(room, room.name);
    if (metadata.inviteCode) used.add(metadata.inviteCode);
  }

  for (let attempt = 0; attempt < 20; attempt += 1) {
    const candidate = generateInviteCode();
    if (!used.has(candidate)) return candidate;
  }

  throw new Error("Could not allocate a unique invite code.");
}

function readRawRoomMetadata(room: Room, fallbackTitle: string) {
  const fallback = {
    app: "skillswaps-meet" as const,
    title: fallbackTitle,
    createdBy: undefined as string | undefined,
    createdAt: undefined as string | undefined,
    accessMode: "open" as MeetingAccessMode,
    waitingRoomEnabled: false,
    isLocked: false,
    inviteCode: undefined as string | undefined,
    microphoneMutedIdentities: [] as string[],
  };

  if (!room.metadata) return fallback;

  try {
    const raw = JSON.parse(room.metadata) as Record<string, unknown>;
    const parsed = roomMetadataSchema.safeParse(raw);
    if (!parsed.success) return fallback;

    return {
      ...raw,
      app: "skillswaps-meet" as const,
      title: parsed.data.title,
      createdBy: parsed.data.createdBy,
      createdAt: parsed.data.createdAt,
      accessMode: parsed.data.accessMode ?? ("open" as MeetingAccessMode),
      waitingRoomEnabled: parsed.data.waitingRoomEnabled ?? false,
      isLocked: parsed.data.isLocked ?? false,
      microphoneMutedIdentities: normalizeIdentityList(
        parsed.data.microphoneMutedIdentities ?? [],
      ),
    };
  } catch {
    return fallback;
  }
}

/**
 * Update trusted server-side room controls. Room metadata is writable only by
 * the server SDK, so a participant cannot grant themselves host controls or
 * unlock a meeting by editing client state.
 */
export async function updateMeetingRoomControls(
  name: string,
  patch: {
    isLocked?: boolean;
    waitingRoomEnabled?: boolean;
    microphoneMutedIdentities?: string[];
  },
): Promise<MeetingRoomDetails | null> {
  const config = requireConfig();
  const service = roomService(config);
  const rooms = await service.listRooms([name]);
  const room = rooms.find((candidate) => candidate.name === name);
  if (!room) return null;

  const metadata = readRawRoomMetadata(room, name);
  const next = {
    ...metadata,
    ...(patch.isLocked === undefined ? {} : { isLocked: patch.isLocked }),
    ...(patch.waitingRoomEnabled === undefined
      ? {}
      : { waitingRoomEnabled: patch.waitingRoomEnabled }),
    ...(patch.microphoneMutedIdentities === undefined
      ? {}
      : {
          microphoneMutedIdentities: normalizeIdentityList(
            patch.microphoneMutedIdentities,
          ),
        }),
    updatedAt: new Date().toISOString(),
  };

  const updated = await service.updateRoomMetadata(name, JSON.stringify(next));
  const parsed = parseRoomMetadata(updated, metadata.title);

  return toMeetingRoomDetails(updated, parsed);
}

/** Check that an identity is currently connected to the room. */
export async function roomHasParticipant(
  name: string,
  identity: string,
): Promise<boolean> {
  const config = requireConfig();
  const participants = await roomService(config).listParticipants(name);
  return participants.some((participant) => participant.identity === identity);
}

/**
 * Disconnect a participant and revoke tokens issued before removal. Existing
 * media sessions are terminated by LiveKit; a removed participant cannot use
 * the same token to reconnect.
 */
export async function removeRoomParticipant(
  name: string,
  identity: string,
): Promise<void> {
  const config = requireConfig();
  await roomService(config).removeParticipant(name, identity, {
    revokeTokenTs: BigInt(Math.floor(Date.now() / 1000)),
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
 * Persist microphone moderation in trusted room metadata so a participant who
 * reconnects with the same identity cannot regain microphone permission from a
 * fresh token. Guest identities are random per join, so a guest who leaves and
 * rejoins appears as a new participant.
 */
export async function updateRoomMicrophoneModeration(
  name: string,
  patch: { mute?: string[]; allow?: string[]; replace?: string[] },
): Promise<MeetingRoomDetails | null> {
  const details = await findMeetingRoom(name);
  if (!details) return null;

  const next = new Set(patch.replace ?? details.microphoneMutedIdentities);
  for (const identity of patch.mute ?? []) next.add(identity);
  for (const identity of patch.allow ?? []) next.delete(identity);

  return updateMeetingRoomControls(name, {
    microphoneMutedIdentities: Array.from(next),
  });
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
  canPublishMicrophone?: boolean;
}): Promise<string> {
  const config = requireConfig();
  const canPublishMicrophone = input.canPublishMicrophone !== false;

  const token = new AccessToken(config.apiKey, config.apiSecret, {
    identity: input.identity,
    name: input.displayName,
    ttl: "2h",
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
    canUpdateOwnMetadata: true,
    ...(canPublishMicrophone
      ? {}
      : {
          canPublishSources: MODERATED_PUBLISH_SOURCES,
        }),
  });

  return token.toJwt();
}

import { z } from "zod";

/**
 * Shared meeting validation. Imported by both client forms and server routes,
 * so keep this module free of secrets and server-only dependencies.
 */

export const ROOM_NAME_MAX_LENGTH = 64;
export const DISPLAY_NAME_MIN_LENGTH = 2;
export const DISPLAY_NAME_MAX_LENGTH = 40;
export const MEETING_TITLE_MIN_LENGTH = 2;
export const MEETING_TITLE_MAX_LENGTH = 80;

export const ROOM_NAME_PATTERN = /^[a-z0-9][a-z0-9-]{2,63}$/;

export const INVITE_CODE_LENGTH = 6;
// 32 characters: 0-9 and A-Z without the easily confused 0, O, 1 and I.
// 32 is a power of two, which lets generators map random bytes without bias.
export const INVITE_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const INVITE_CODE_PATTERN = /^[A-HJ-NP-Z2-9]{6}$/;
const INVITE_CODE_CANDIDATE_PATTERN = /^[A-Za-z0-9]{6}$/;

export const inviteCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(
    INVITE_CODE_PATTERN,
    "Use the 6-character invite code (without O, 0, I or 1).",
  );

export const MEETING_ACCESS_MODES = ["open", "authenticated"] as const;
export type MeetingAccessMode = (typeof MEETING_ACCESS_MODES)[number];

const noControlCharacters = (value: string) =>
  !/[\u0000-\u001f\u007f]/.test(value);

export const displayNameSchema = z
  .string()
  .trim()
  .min(DISPLAY_NAME_MIN_LENGTH, "Use at least 2 characters.")
  .max(DISPLAY_NAME_MAX_LENGTH, "Use 40 characters or fewer.")
  .refine(noControlCharacters, "Remove unsupported characters.");

export const roomNameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Meeting codes are at least 3 characters.")
  .max(ROOM_NAME_MAX_LENGTH, "Meeting codes are at most 64 characters.")
  .regex(
    ROOM_NAME_PATTERN,
    "Use lowercase letters, numbers and hyphens only.",
  );

export const meetingAccessModeSchema = z.enum(MEETING_ACCESS_MODES);

export const createMeetingSchema = z.strictObject({
  title: z
    .string()
    .trim()
    .min(MEETING_TITLE_MIN_LENGTH, "Give your meeting a title.")
    .max(MEETING_TITLE_MAX_LENGTH, "Use 80 characters or fewer.")
    .refine(noControlCharacters, "Remove unsupported characters."),
  hostName: displayNameSchema,
  accessMode: meetingAccessModeSchema,
  waitingRoomEnabled: z.boolean(),
});

const secretSchema = z.string().regex(/^[a-f0-9]{64}$/);

export const waitingRequestCredentialsSchema = z.strictObject({
  roomName: roomNameSchema,
  requestId: z.string().uuid("The waiting-room request isn't valid."),
  requestSecret: secretSchema,
});

export const joinMeetingSchema = z.strictObject({
  roomName: roomNameSchema,
  participantName: displayNameSchema,
  // Present only when an already-created waiting-room request is being
  // redeemed for a token. The secret is generated server-side.
  waitingRequestId: z.string().uuid().optional(),
  waitingRequestSecret: secretSchema.optional(),
}).refine(data => Boolean(data.waitingRequestId) === Boolean(data.waitingRequestSecret));

const participantIdentitySchema = z.union([z.uuid(), z.string().regex(/^guest_[a-f0-9]{64}$/)]);

export const moderationActionSchema = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("lock") }),
  z.strictObject({ action: z.literal("unlock") }),
  z.strictObject({
    action: z.literal("admit"),
    requestId: z.string().uuid("The waiting-room request isn't valid."),
  }),
  z.strictObject({
    action: z.literal("reject"),
    requestId: z.string().uuid("The waiting-room request isn't valid."),
  }),
  z.strictObject({
    action: z.literal("remove"),
    identity: participantIdentitySchema,
  }),
  z.strictObject({
    action: z.literal("mute-participant"),
    identity: participantIdentitySchema,
  }),
  z.strictObject({
    action: z.literal("request-unmute"),
    identity: participantIdentitySchema,
  }),
  z.strictObject({
    action: z.literal("mute-all"),
    remaining: z.array(participantIdentitySchema).min(1).max(24).optional(),
  }),
]);

export type CreateMeetingInput = z.infer<typeof createMeetingSchema>;
export type JoinMeetingInput = z.infer<typeof joinMeetingSchema>;
export type ModerationAction = z.infer<typeof moderationActionSchema>;
export type WaitingRequestCredentials = z.infer<
  typeof waitingRequestCredentialsSchema
>;

export type JoinTarget =
  | { kind: "room"; roomName: string }
  | { kind: "invite-code"; inviteCode: string }
  | { kind: "invalid" };

/**
 * Classify what the guest typed into Join meeting. Invite links and room
 * names stay on the existing fast path; a 6-character code is resolved by the
 * server before redirecting to the room.
 */
export function parseJoinInput(input: string): JoinTarget {
  const value = input.trim();
  if (!value) return { kind: "invalid" };

  let candidate = value;
  let extractedFromUrl = false;

  try {
    if (/^https?:\/\//i.test(value)) {
      extractedFromUrl = true;
      const url = new URL(value);
      const segments = url.pathname.split("/").filter(Boolean);
      const meetingIndex = segments.indexOf("meeting");
      candidate =
        meetingIndex >= 0 && segments[meetingIndex + 1]
          ? segments[meetingIndex + 1]!
          : (segments.at(-1) ?? "");
    } else if (value.startsWith("/")) {
      extractedFromUrl = true;
      const segments = value.split("/").filter(Boolean);
      const meetingIndex = segments.indexOf("meeting");
      candidate =
        meetingIndex >= 0 && segments[meetingIndex + 1]
          ? segments[meetingIndex + 1]!
          : (segments.at(-1) ?? "");
    }
  } catch {
    return { kind: "invalid" };
  }

  // Strip any query string or hash that survived URL parsing.
  candidate = (candidate.split(/[?#]/)[0] ?? "").trim();

  if (extractedFromUrl) {
    const roomName = candidate.toLowerCase();
    return ROOM_NAME_PATTERN.test(roomName)
      ? { kind: "room", roomName }
      : { kind: "invalid" };
  }

  // A bare 6-character alphanumeric value is an invite-code attempt. Validate
  // it as a code rather than silently treating it as a room name.
  if (INVITE_CODE_CANDIDATE_PATTERN.test(candidate)) {
    const parsedCode = inviteCodeSchema.safeParse(candidate);
    return parsedCode.success
      ? { kind: "invite-code", inviteCode: parsedCode.data }
      : { kind: "invalid" };
  }

  const roomName = candidate.toLowerCase();
  return ROOM_NAME_PATTERN.test(roomName)
    ? { kind: "room", roomName }
    : { kind: "invalid" };
}

/**
 * Accept a full invite URL, a path, or a raw room name and return the room
 * slug. Kept for callers that only need the legacy room-name path.
 */
export function normalizeRoomInput(input: string): string | null {
  const target = parseJoinInput(input);
  return target.kind === "room" ? target.roomName : null;
}

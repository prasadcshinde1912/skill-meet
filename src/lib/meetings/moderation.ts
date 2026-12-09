/**
 * Shared microphone-moderation contract.
 *
 * The server is the only writer of participant moderation attributes. Clients
 * read the attribute to render state; they never grant themselves host powers
 * from it. Keep this module free of server-only imports so both sides can use
 * the same topic, attribute keys and message parser.
 */

export const MICROPHONE_MODERATION_ATTRIBUTE = "ssm.microphoneModeration";
export const MICROPHONE_MODERATION_MUTED = "muted";
export const MICROPHONE_MODERATION_ALLOWED = "allowed";

export const MEETING_MODERATION_TOPIC = "ssm.moderation";

export type MeetingModerationMessage =
  | {
      type: "unmute-request";
      roomName: string;
      requestedBy: string;
      at: number;
    }
  | {
      type: "microphone-muted";
      roomName: string;
      at: number;
    };

export function encodeMeetingModerationMessage(
  message: MeetingModerationMessage,
): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(message));
}

export function parseMeetingModerationMessage(
  payload: Uint8Array,
): MeetingModerationMessage | null {
  try {
    const parsed = JSON.parse(new TextDecoder().decode(payload)) as unknown;
    if (!parsed || typeof parsed !== "object") return null;

    const entry = parsed as Record<string, unknown>;
    if (typeof entry.type !== "string") return null;
    if (typeof entry.roomName !== "string") return null;

    if (entry.type === "unmute-request") {
      return {
        type: "unmute-request",
        roomName: entry.roomName,
        requestedBy:
          typeof entry.requestedBy === "string" ? entry.requestedBy : "The host",
        at: typeof entry.at === "number" ? entry.at : Date.now(),
      };
    }

    if (entry.type === "microphone-muted") {
      return {
        type: "microphone-muted",
        roomName: entry.roomName,
        at: typeof entry.at === "number" ? entry.at : Date.now(),
      };
    }

    return null;
  } catch {
    return null;
  }
}

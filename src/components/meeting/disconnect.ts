import { DisconnectReason } from "livekit-client";

export function describeDisconnectReason(
  reason?: DisconnectReason,
): string | null {
  switch (reason) {
    case undefined:
      return null;
    case DisconnectReason.CLIENT_INITIATED:
      return "You left the room.";
    case DisconnectReason.DUPLICATE_IDENTITY:
      return "This meeting was opened in another tab or browser.";
    case DisconnectReason.SERVER_SHUTDOWN:
      return "The media server restarted. Rejoin to continue.";
    case DisconnectReason.PARTICIPANT_REMOVED:
      return "You were removed from the room.";
    case DisconnectReason.ROOM_DELETED:
    case DisconnectReason.ROOM_CLOSED:
      return "The room was closed.";
    case DisconnectReason.STATE_MISMATCH:
      return "The connection lost sync. Rejoin to continue.";
    case DisconnectReason.SIGNAL_CLOSE:
      return "The connection closed unexpectedly.";
    case DisconnectReason.JOIN_FAILURE:
      return "The room could not be joined.";
    default:
      return "The connection ended.";
  }
}

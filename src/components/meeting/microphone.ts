import type { Participant } from "livekit-client";
import {
  MICROPHONE_MODERATION_ATTRIBUTE,
  MICROPHONE_MODERATION_MUTED,
} from "@/lib/meetings/moderation";

export type MicrophoneAccessCode =
  | "unsupported"
  | "insecure"
  | "permission-denied"
  | "not-found"
  | "in-use"
  | "timeout"
  | "error";

class MicrophonePermissionTimeoutError extends Error {
  constructor() {
    super("Microphone permission timed out.");
    this.name = "MicrophonePermissionTimeoutError";
  }
}

export type MicrophoneAccessResult =
  | { ok: true }
  | { ok: false; code: MicrophoneAccessCode; message: string };

/**
 * Turn a DOM capture failure into a clear, user-facing explanation. The same
 * messages are used by the pre-join check and the in-meeting controls.
 */
export function describeMicrophoneError(error: unknown): {
  code: MicrophoneAccessCode;
  message: string;
} {
  if (error instanceof DOMException) {
    switch (error.name) {
      case "NotAllowedError":
      case "PermissionDeniedError":
      case "SecurityError":
        return {
          code: "permission-denied",
          message:
            "Microphone access is blocked. Allow microphone access from your browser's site settings, then try again.",
        };
      case "NotFoundError":
      case "DevicesNotFoundError":
      case "OverconstrainedError":
        return {
          code: "not-found",
          message:
            "We couldn't find a microphone on this device. Connect one, then try again.",
        };
      case "NotReadableError":
      case "TrackStartError":
      case "AbortError":
        return {
          code: "in-use",
          message:
            "Your microphone is busy or unavailable. Close any other app using it, then try again.",
        };
      default:
        break;
    }
  }

  return {
    code: "error",
    message:
      "We couldn't start your microphone. Check your browser permissions and device, then try again.",
  };
}

const TIMEOUT_MESSAGE =
  "Your browser didn't answer the microphone prompt. Allow microphone access, then use the microphone button to try again.";
const PERMISSION_DENIED_MESSAGE =
  "Microphone access is blocked. Allow microphone access from your browser's site settings, then try again.";
const NOT_FOUND_MESSAGE =
  "We couldn't find a microphone on this device. Connect one, then try again.";

/**
 * Browsers keep `getUserMedia` pending until the user answers the permission
 * prompt. If the prompt is hidden, ignored, or queued behind another request,
 * the promise can stay pending forever. The Permissions API lets us fail fast
 * when access is already blocked instead of spending the full timeout.
 */
async function getMicrophonePermissionState(): Promise<
  PermissionState | "unknown"
> {
  try {
    if (!navigator.permissions?.query) return "unknown";
    const status = await navigator.permissions.query({
      name: "microphone" as PermissionName,
    });
    return status.state;
  } catch {
    // The microphone permission name is not supported by every browser
    // (notably Firefox and some Safari versions).
    return "unknown";
  }
}

/**
 * No microphone hardware is a permanent failure. This runs alongside the
 * capture request; an empty device list is treated as "unknown" because some
 * browsers hide devices until permission is granted.
 */
async function hasAudioInputDevice(): Promise<boolean | null> {
  try {
    if (!navigator.mediaDevices?.enumerateDevices) return null;
    const devices = await navigator.mediaDevices.enumerateDevices();
    if (devices.some((device) => device.kind === "audioinput")) return true;
    return devices.length > 0 ? false : null;
  } catch {
    return null;
  }
}

// A permission prompt can outlive our timeout. Keep the underlying request so
// a retry after joining reuses it instead of opening a second prompt, and stop
// the temporary stream exactly once when it finally settles.
let pendingMicrophoneRequest: Promise<MediaStream> | null = null;

function requestMicrophoneStream(): Promise<MediaStream> {
  if (pendingMicrophoneRequest) return pendingMicrophoneRequest;

  const request = navigator.mediaDevices.getUserMedia({ audio: true });
  const shared = request.then((stream) => {
    // The stream only proves permission/device access; LiveKit creates the
    // real publish track. Always release it so the browser's mic indicator
    // does not stay on, even when every caller has already timed out.
    stream.getTracks().forEach((track) => track.stop());
    return stream;
  });

  const clear = () => {
    if (pendingMicrophoneRequest === shared) pendingMicrophoneRequest = null;
  };

  pendingMicrophoneRequest = shared;
  shared.then(clear, clear);
  return shared;
}

type MicrophoneAccessFailure = Extract<
  MicrophoneAccessResult,
  { ok: false }
>;

/**
 * Resolve only when permission or hardware makes capture impossible. The
 * capture request has already started by the time this runs, so these checks
 * can shorten the wait but must never delay the gesture-bound getUserMedia call.
 */
async function getDefinitiveMicrophoneFailure(
  skipDeviceCheck: boolean,
): Promise<MicrophoneAccessFailure> {
  const permission = await getMicrophonePermissionState();
  if (permission === "denied") {
    return {
      ok: false,
      code: "permission-denied",
      message: PERMISSION_DENIED_MESSAGE,
    };
  }

  if (!skipDeviceCheck) {
    const deviceAvailable = await hasAudioInputDevice();
    if (deviceAvailable === false) {
      return { ok: false, code: "not-found", message: NOT_FOUND_MESSAGE };
    }
  }

  // Nothing definitive: let the capture request or the timeout decide.
  return new Promise<never>(() => undefined);
}

/**
 * Request microphone permission inside the user's click/join gesture. This is
 * important for guests: LiveKit publishes tracks after the async token request,
 * and some browsers (notably Safari) refuse microphone capture when the
 * original user activation has expired.
 *
 * The temporary stream is stopped immediately. Permission remains granted, so
 * LiveKit can create its own publish track after connecting.
 */
export async function requestMicrophoneAccess(
  timeoutMs = 12_000,
): Promise<MicrophoneAccessResult> {
  if (typeof window === "undefined") {
    return {
      ok: false,
      code: "unsupported",
      message: "Microphone access is only available in the browser.",
    };
  }

  if (!window.isSecureContext) {
    return {
      ok: false,
      code: "insecure",
      message:
        "Microphone access needs HTTPS or localhost. Open this meeting over a secure connection, then try again.",
    };
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    return {
      ok: false,
      code: "unsupported",
      message:
        "This browser doesn't support microphone capture. Try a current version of Chrome, Firefox, Edge or Safari.",
    };
  }

  // Capture whether a prompt request already exists before we start or reuse
  // one. Device enumeration is unreliable while the prompt is unanswered.
  const hadPendingRequest = pendingMicrophoneRequest !== null;

  // Start capture synchronously, before any await. Safari and some other
  // browsers only allow getUserMedia while the join click still has user
  // activation; awaiting the permission/device checks first can lose it.
  let request: Promise<MediaStream>;
  try {
    request = requestMicrophoneStream();
  } catch (error) {
    return { ok: false, ...describeMicrophoneError(error) };
  }

  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    const outcome = await Promise.race([
      request.then(() => null),
      getDefinitiveMicrophoneFailure(hadPendingRequest),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new MicrophonePermissionTimeoutError());
        }, timeoutMs);
      }),
    ]);

    if (outcome === null) return { ok: true };
    return outcome;
  } catch (error) {
    if (error instanceof MicrophonePermissionTimeoutError) {
      return { ok: false, code: "timeout", message: TIMEOUT_MESSAGE };
    }

    const failure = describeMicrophoneError(error);
    return { ok: false, ...failure };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const MICROPHONE_TRACK_SOURCE = 2;

/**
 * True when a host has removed microphone publish permission. The server
 * writes both a participant attribute and a LiveKit permission; checking both
 * keeps the UI correct through reconnects and permission refreshes.
 */
export function isMicrophoneModeratedParticipant(
  participant: Pick<Participant, "attributes" | "permissions">,
): boolean {
  if (
    participant.attributes?.[MICROPHONE_MODERATION_ATTRIBUTE] ===
    MICROPHONE_MODERATION_MUTED
  ) {
    return true;
  }

  const permission = participant.permissions;
  if (!permission?.canPublish) return false;

  const sources = (permission.canPublishSources ?? []).map(Number);
  // An empty source list means "all sources" in LiveKit. A non-empty list that
  // omits the microphone is the host-applied mute state.
  return (
    sources.length > 0 && !sources.includes(MICROPHONE_TRACK_SOURCE)
  );
}

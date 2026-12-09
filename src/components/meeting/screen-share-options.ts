import type { ScreenShareCaptureOptions } from "livekit-client";

export type ScreenShareSurface = "monitor" | "window" | "browser";

export type ScreenShareSupport = {
  /** getDisplayMedia is available in this browser/context. */
  available: boolean;
  /** Chromium-based browsers honour the extra display-capture hints. */
  chromium: boolean;
  /** Tab/system audio is best supported by Chromium browsers. */
  systemAudio: boolean;
};

function isChromiumBased(): boolean {
  if (typeof navigator === "undefined") return false;

  const nav = navigator as Navigator & { userAgentData?: unknown };
  if (nav.userAgentData) return true;

  const userAgent = navigator.userAgent;
  // iOS browsers all use WebKit even when their names contain Chrome/Edge.
  if (/CriOS|FxiOS|EdgiOS/.test(userAgent)) return false;

  return /Chrome\/|Chromium\/|Edg\/|OPR\/|Brave\//.test(userAgent);
}

export function getScreenShareSupport(): ScreenShareSupport {
  const available =
    typeof navigator !== "undefined" &&
    typeof navigator.mediaDevices?.getDisplayMedia === "function";
  const chromium = available && isChromiumBased();

  return {
    available,
    chromium,
    systemAudio: chromium,
  };
}

/**
 * Builds getDisplayMedia hints for LiveKit's screen-share publication.
 *
 * `displaySurface` is only a hint: the browser/OS still owns the final picker,
 * and several browsers (or Linux desktop portals) ignore it. We deliberately
 * keep the native picker in place so the user stays in control of what is
 * actually shared.
 */
export function buildScreenShareOptions(
  surface: ScreenShareSurface,
  includeAudio: boolean,
  support: ScreenShareSupport,
): ScreenShareCaptureOptions {
  const wantsAudio = includeAudio && support.systemAudio;

  return {
    audio: wantsAudio,
    video: { displaySurface: surface },
    // Never offer the meeting tab itself, which would create a mirror loop.
    selfBrowserSurface: "exclude",
    // Chromium can show a "switch tab" control while a tab is being shared.
    surfaceSwitching: surface === "browser" ? "include" : "exclude",
    systemAudio: wantsAudio ? "include" : "exclude",
    contentHint: "detail",
  };
}

/**
 * Browsers reject `getDisplayMedia()` with `AbortError` (or sometimes
 * `NotAllowedError`) when the user dismisses the native picker. That is a
 * normal cancellation, not a failure: callers should quietly return to the
 * meeting and must never stop an already-published screen-share track because
 * of it.
 */
export function isScreenShareCancellation(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("name" in error)) {
    return false;
  }

  const { name } = error as { name?: unknown };
  return name === "AbortError" || name === "NotAllowedError";
}

export function describeScreenShareError(error: unknown): string {
  if (error instanceof DOMException) {
    switch (error.name) {
      case "NotAllowedError":
      case "AbortError":
        return "Screen sharing was cancelled or wasn't allowed. You can try again whenever you're ready.";
      case "NotReadableError":
        return "Your screen couldn't be captured. Close other apps that may be using the display, then try again.";
      case "NotFoundError":
        return "No screen or window was available to share. Check your display and try again.";
      case "NotSupportedError":
        return "This browser doesn't support the selected sharing mode. Try another option or use desktop Chrome, Edge, Brave or Firefox.";
      case "SecurityError":
        return "Screen sharing needs a secure HTTPS connection. Open the meeting over HTTPS, then try again.";
      case "InvalidStateError":
        return "Screen sharing is already in progress. Stop the other sharing session, then try again.";
      case "OverconstrainedError":
        return "This browser couldn't match the requested share type. Choose another option or use your browser's own picker.";
      default:
        break;
    }
  }

  if (error instanceof Error && error.name === "DeviceUnsupportedError") {
    return "Screen sharing isn't available in this browser. Try desktop Chrome, Edge, Brave or Firefox.";
  }

  if (error instanceof Error && error.name === "TrackInvalidError") {
    return "The browser didn't return a screen track. Choose another source, then try again.";
  }

  return "Screen sharing couldn't start. Try again, or use the browser's own sharing controls.";
}

"use client";

/**
 * The raw waiting-room secret is only known to the browser that created the
 * request. Keeping it in per-tab sessionStorage lets a refresh or reconnect
 * resume the same request instead of creating a duplicate, and it disappears
 * when the tab closes. Only the SHA-256 hash is stored in Supabase.
 */

const STORAGE_PREFIX = "skillswaps:waiting-request:";

export type StoredWaitingCredentials = {
  requestId: string;
  requestSecret: string;
  participantName: string;
};

function storageKey(roomName: string): string {
  return `${STORAGE_PREFIX}${roomName}`;
}

export function readWaitingCredentials(
  roomName: string,
): StoredWaitingCredentials | null {
  try {
    const raw = window.sessionStorage.getItem(storageKey(roomName));
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<StoredWaitingCredentials>;
    if (
      typeof parsed.requestId !== "string" ||
      typeof parsed.requestSecret !== "string" ||
      typeof parsed.participantName !== "string"
    ) {
      return null;
    }

    return {
      requestId: parsed.requestId,
      requestSecret: parsed.requestSecret,
      participantName: parsed.participantName,
    };
  } catch {
    return null;
  }
}

export function saveWaitingCredentials(
  roomName: string,
  credentials: StoredWaitingCredentials,
): void {
  try {
    window.sessionStorage.setItem(
      storageKey(roomName),
      JSON.stringify(credentials),
    );
  } catch {
    // Storage can be unavailable (private mode/quota); the in-memory state
    // still works for this page.
  }
}

export function clearWaitingCredentials(roomName: string): void {
  try {
    window.sessionStorage.removeItem(storageKey(roomName));
  } catch {
    // Non-fatal.
  }
}

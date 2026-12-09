"use client";

import { useSyncExternalStore } from "react";
import { DISPLAY_NAME_STORAGE_KEY } from "@/lib/constants";

function subscribe() {
  return () => undefined;
}

function getSnapshot(): string {
  try {
    return window.sessionStorage.getItem(DISPLAY_NAME_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function getServerSnapshot(): string {
  return "";
}

/**
 * Read the last display name from sessionStorage without causing a hydration
 * mismatch. React uses the server snapshot during hydration, then re-renders
 * with the browser value.
 */
export function useStoredDisplayName(): string {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

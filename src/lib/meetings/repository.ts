import "server-only";

import { generateInviteCode } from "@/lib/meetings/invite-code";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { MeetingAccessMode } from "@/lib/validation/meeting";

/**
 * Meeting history repository.
 *
 * Persistence is optional infrastructure, not fake state:
 * - When Supabase is not configured, callers must not claim history exists.
 * - When the `meetings` table has not been created, the UI shows an explicit
 *   "storage not set up" state instead of an empty history list.
 *
 * All queries run through the user's session and are additionally scoped to
 * `owner_id`. Row-level security in the migration enforces the same rule.
 */

export type OwnedMeeting = {
  id: string;
  roomName: string;
  inviteCode: string;
  title: string;
  accessMode: MeetingAccessMode;
  createdAt: string;
};

type MeetingRow = {
  id: string;
  room_name: string;
  invite_code: string;
  title: string;
  access_mode: string;
  created_at: string;
};

export type RecordMeetingResult =
  | { ok: true; inviteCode: string }
  | { ok: false; reason: "not-configured" | "schema-missing" | "unavailable" };

export type ResolveInviteCodeResult =
  | { status: "ok"; roomName: string }
  | { status: "not-found" }
  | { status: "not-configured" | "schema-missing" | "unavailable" };

export type MeetingHistoryResult =
  | { status: "ok"; meetings: OwnedMeeting[] }
  | { status: "not-configured" }
  | { status: "schema-missing" }
  | { status: "unavailable" };

export type MeetingWaitingAccessResult =
  | { status: "pending"; requestId: string; requestSecret: string }
  | {
      status:
        | "not-required"
        | "locked"
        | "not-found"
        | "full"
        | "invalid"
        | "not-configured"
        | "schema-missing"
        | "unavailable";
    };

export type WaitingRequestOutcome =
  | "pending"
  | "admitted"
  | "rejected"
  | "expired"
  | "cancelled";

export type WaitingStatusOutcome =
  | WaitingRequestOutcome
  | "locked"
  | "not-required";

export type MeetingWaitingStatus =
  | {
      /**
       * The RPC's combined outcome (it folds in the stored meeting flags).
       * Authorization and UI decisions use `requestStatus` plus the live
       * LiveKit room flags instead, so a stale database flag cannot block or
       * bypass host policy.
       */
      status: WaitingStatusOutcome;
      requestStatus: WaitingRequestOutcome;
      roomName: string | null;
      displayName: string | null;
      isLocked: boolean;
      waitingRoomEnabled: boolean;
    }
  | {
      status: "not-found" | "not-configured" | "schema-missing" | "unavailable";
    };

export type ConsumeWaitingRequestResult =
  | { ok: true }
  | {
      ok: false;
      reason: "not-found" | "not-configured" | "schema-missing" | "unavailable";
    };

export type WaitingRequestSummary = {
  id: string;
  displayName: string;
  createdAt: string;
  requesterId: string | null;
};

export type WaitingRequestListResult =
  | { status: "ok"; requests: WaitingRequestSummary[] }
  | { status: "not-configured" | "schema-missing" | "unavailable" };

export type MeetingControlsPatch = {
  isLocked?: boolean;
  waitingRoomEnabled?: boolean;
};

export type MeetingControlsResult =
  | { ok: true }
  | {
      ok: false;
      reason: "not-found" | "not-configured" | "schema-missing" | "unavailable";
    };

export type DecideWaitingRequestResult =
  | { ok: true }
  | {
      ok: false;
      reason: "not-found" | "not-configured" | "schema-missing" | "unavailable";
    };

function isSchemaMissing(code: string | null | undefined): boolean {
  return (
    code === "42P01" || // Postgres undefined_table
    code === "42703" || // Postgres undefined_column (new migration not applied)
    code === "42883" || // Postgres undefined_function (RPC not applied)
    code === "PGRST202" || // PostgREST RPC not found
    code === "PGRST204" || // PostgREST column not found
    code === "PGRST205" || // PostgREST table not found
    code === "42501" // permission denied (RLS/grants not applied)
  );
}

function isInviteCodeCollision(error: {
  code?: string | null;
  message?: string | null;
  details?: string | null;
}): boolean {
  if (error.code !== "23505") return false;
  const detail = `${error.message ?? ""} ${error.details ?? ""}`.toLowerCase();
  // Retry only when the unique violation is for invite_code. A room_name
  // collision is not fixed by generating another code.
  return detail.includes("invite_code") || !detail.includes("room_name");
}

type WaitingAccessRow = {
  outcome: string;
  request_id: string | null;
  request_secret: string | null;
};

type WaitingStatusRow = {
  outcome: string;
  request_status: string | null;
  room_name: string | null;
  display_name: string | null;
  is_locked: boolean | null;
  waiting_room_enabled: boolean | null;
};

const WAITING_STATUSES = new Set([
  "pending",
  "admitted",
  "rejected",
  "expired",
  "cancelled",
  "locked",
  "not-required",
]);

const WAITING_REQUEST_OUTCOMES = new Set<WaitingRequestOutcome>([
  "pending",
  "admitted",
  "rejected",
  "expired",
  "cancelled",
]);

function normalizeAccessMode(value: string): MeetingAccessMode {
  return value === "authenticated" ? "authenticated" : "open";
}

export async function recordMeeting(input: {
  roomName: string;
  title: string;
  ownerId: string;
  accessMode: MeetingAccessMode;
  waitingRoomEnabled: boolean;
}): Promise<RecordMeetingResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, reason: "not-configured" };

  // The database UNIQUE constraint is the source of truth. Retry with a fresh
  // code on collisions; never rely on a client-side uniqueness check.
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const inviteCode = generateInviteCode();
    const { error } = await supabase.from("meetings").insert({
      room_name: input.roomName,
      invite_code: inviteCode,
      title: input.title,
      owner_id: input.ownerId,
      access_mode: input.accessMode,
      waiting_room_enabled: input.waitingRoomEnabled,
      is_locked: false,
    });

    if (!error) return { ok: true, inviteCode };

    if (isInviteCodeCollision(error)) {
      continue;
    }

    console.error(
      "[meetings] Failed to record meeting:",
      error.code ?? "unknown",
    );

    return {
      ok: false,
      reason: isSchemaMissing(error.code) ? "schema-missing" : "unavailable",
    };
  }

  console.error("[meetings] Could not allocate a unique invite code.");
  return { ok: false, reason: "unavailable" };
}

/**
 * Best-effort cleanup when LiveKit room creation fails after the database row
 * was inserted. The row is deleted only through the owner's session.
 */
export async function deleteMeetingRecord(roomName: string): Promise<void> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return;

  const { error } = await supabase
    .from("meetings")
    .delete()
    .eq("room_name", roomName);

  if (error) {
    console.error(
      "[meetings] Failed to clean up meeting record:",
      error.code ?? "unknown",
    );
  }
}

/**
 * Resolve a short invite code to its internal room name. The security-definer
 * RPC returns only room_name, so guests never receive owner ids or other
 * private meeting fields.
 */
export async function resolveMeetingInviteCode(
  inviteCode: string,
): Promise<ResolveInviteCodeResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { status: "not-configured" };

  const { data, error } = await supabase.rpc("resolve_meeting_invite_code", {
    p_invite_code: inviteCode,
  });

  if (error) {
    console.error(
      "[meetings] Failed to resolve invite code:",
      error.code ?? "unknown",
    );
    return {
      status: isSchemaMissing(error.code) ? "schema-missing" : "unavailable",
    };
  }

  const row = (data as unknown as Array<{ room_name?: string | null }> | null)?.[0];
  const roomName = row?.room_name;
  return roomName ? { status: "ok", roomName } : { status: "not-found" };
}

/**
 * Read the invite code for a known room. Used to display the backfilled code
 * for older meetings whose LiveKit metadata predates invite codes.
 */
export async function getMeetingInviteCode(
  roomName: string,
): Promise<string | null> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return null;

  const { data, error } = await supabase.rpc("get_meeting_invite_code", {
    p_room_name: roomName,
  });

  if (error) {
    if (!isSchemaMissing(error.code)) {
      console.error(
        "[meetings] Failed to load invite code:",
        error.code ?? "unknown",
      );
    }
    return null;
  }

  return typeof data === "string" ? data : null;
}

export async function listOwnedMeetings(
  ownerId: string,
): Promise<MeetingHistoryResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { status: "not-configured" };

  const { data, error } = await supabase
    .from("meetings")
    .select("id, room_name, invite_code, title, access_mode, created_at")
    .eq("owner_id", ownerId)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    console.error(
      "[meetings] Failed to load meeting history:",
      error.code ?? "unknown",
    );
    return {
      status: isSchemaMissing(error.code) ? "schema-missing" : "unavailable",
    };
  }

  const rows = (data ?? []) as unknown as MeetingRow[];

  return {
    status: "ok",
    meetings: rows.map((row) => ({
      id: row.id,
      roomName: row.room_name,
      inviteCode: row.invite_code,
      title: row.title,
      accessMode: normalizeAccessMode(row.access_mode),
      createdAt: row.created_at,
    })),
  };
}

/**
 * Create a waiting-room request. Called through a narrow security-definer RPC
 * because guests do not have a Supabase session. The raw secret is returned
 * only to the caller and is never stored.
 */
export async function requestMeetingAccess(input: {
  roomName: string;
  displayName: string;
}): Promise<MeetingWaitingAccessResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { status: "not-configured" };

  const { data, error } = await supabase.rpc("request_meeting_access", {
    p_room_name: input.roomName,
    p_display_name: input.displayName,
  });

  if (error) {
    console.error(
      "[meetings] Failed to create waiting-room request:",
      error.code ?? "unknown",
    );
    return {
      status: isSchemaMissing(error.code) ? "schema-missing" : "unavailable",
    };
  }

  const row = (data as unknown as WaitingAccessRow[] | null)?.[0];
  if (!row) return { status: "unavailable" };

  switch (row.outcome) {
    case "pending":
      if (!row.request_id || !row.request_secret) {
        return { status: "unavailable" };
      }
      return {
        status: "pending",
        requestId: row.request_id,
        requestSecret: row.request_secret,
      };
    case "not-required":
    case "locked":
    case "not-found":
    case "full":
    case "invalid":
      return { status: row.outcome };
    default:
      return { status: "unavailable" };
  }
}

/**
 * Check a waiting request using the unguessable secret held by the joining
 * browser. The RPC verifies the SHA-256 hash and returns only that request.
 */
export async function getMeetingWaitingStatus(input: {
  requestId: string;
  requestSecret: string;
}): Promise<MeetingWaitingStatus> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { status: "not-configured" };

  const { data, error } = await supabase.rpc("get_meeting_access_request", {
    p_request_id: input.requestId,
    p_request_secret: input.requestSecret,
  });

  if (error) {
    console.error(
      "[meetings] Failed to check waiting-room request:",
      error.code ?? "unknown",
    );
    return {
      status: isSchemaMissing(error.code) ? "schema-missing" : "unavailable",
    };
  }

  const row = (data as unknown as WaitingStatusRow[] | null)?.[0];
  if (!row) return { status: "unavailable" };

  if (row.outcome === "not-found") return { status: "not-found" };
  if (!WAITING_STATUSES.has(row.outcome)) return { status: "unavailable" };

  const requestStatus = row.request_status ?? "";
  if (!WAITING_REQUEST_OUTCOMES.has(requestStatus as WaitingRequestOutcome)) {
    return { status: "unavailable" };
  }

  return {
    status: row.outcome as WaitingStatusOutcome,
    requestStatus: requestStatus as WaitingRequestOutcome,
    roomName: row.room_name,
    displayName: row.display_name,
    isLocked: Boolean(row.is_locked),
    waitingRoomEnabled: Boolean(row.waiting_room_enabled),
  };
}

/**
 * Redeem an admitted waiting request exactly once. The caller must present the
 * same secret used when the request was created.
 */
export async function consumeMeetingWaitingRequest(input: {
  requestId: string;
  requestSecret: string;
}): Promise<ConsumeWaitingRequestResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, reason: "not-configured" };

  const { data, error } = await supabase.rpc(
    "consume_meeting_access_request",
    {
      p_request_id: input.requestId,
      p_request_secret: input.requestSecret,
    },
  );

  if (error) {
    console.error(
      "[meetings] Failed to redeem waiting-room request:",
      error.code ?? "unknown",
    );
    return {
      ok: false,
      reason: isSchemaMissing(error.code) ? "schema-missing" : "unavailable",
    };
  }

  return data === true ? { ok: true } : { ok: false, reason: "not-found" };
}

/** List pending waiting-room requests for the host's People panel. */
export async function listWaitingRequests(input: {
  roomName: string;
  ownerId: string;
}): Promise<WaitingRequestListResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { status: "not-configured" };

  const { data, error } = await supabase
    .from("meeting_waiting_requests")
    .select("id, display_name, created_at, requester_id")
    .eq("owner_id", input.ownerId)
    .eq("room_name", input.roomName)
    .eq("status", "pending")
    .order("created_at", { ascending: true })
    .limit(50);

  if (error) {
    console.error(
      "[meetings] Failed to list waiting-room requests:",
      error.code ?? "unknown",
    );
    return {
      status: isSchemaMissing(error.code) ? "schema-missing" : "unavailable",
    };
  }

  const rows = (data ?? []) as unknown as Array<{
    id: string;
    display_name: string;
    created_at: string;
    requester_id: string | null;
  }>;

  return {
    status: "ok",
    requests: rows.map((row) => ({
      id: row.id,
      displayName: row.display_name,
      createdAt: row.created_at,
      requesterId: row.requester_id,
    })),
  };
}

/** Admit or reject one pending request. RLS also scopes this to the owner. */
export async function decideWaitingRequest(input: {
  requestId: string;
  roomName: string;
  ownerId: string;
  decision: "admit" | "reject";
}): Promise<DecideWaitingRequestResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, reason: "not-configured" };

  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("meeting_waiting_requests")
    .update({
      status: input.decision === "admit" ? "admitted" : "rejected",
      decided_at: now,
      updated_at: now,
    })
    .eq("id", input.requestId)
    .eq("owner_id", input.ownerId)
    .eq("room_name", input.roomName)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();

  if (error) {
    console.error(
      "[meetings] Failed to decide waiting-room request:",
      error.code ?? "unknown",
    );
    return {
      ok: false,
      reason: isSchemaMissing(error.code) ? "schema-missing" : "unavailable",
    };
  }

  if (!data) return { ok: false, reason: "not-found" };
  return { ok: true };
}

/** Persist host controls so they survive restarts and are auditable. */
export async function updateMeetingControls(input: {
  roomName: string;
  ownerId: string;
  patch: MeetingControlsPatch;
}): Promise<MeetingControlsResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) return { ok: false, reason: "not-configured" };

  const patch: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if (input.patch.isLocked !== undefined) {
    patch.is_locked = input.patch.isLocked;
  }
  if (input.patch.waitingRoomEnabled !== undefined) {
    patch.waiting_room_enabled = input.patch.waitingRoomEnabled;
  }

  const { data, error } = await supabase
    .from("meetings")
    .update(patch)
    .eq("room_name", input.roomName)
    .eq("owner_id", input.ownerId)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error(
      "[meetings] Failed to update meeting controls:",
      error.code ?? "unknown",
    );
    return {
      ok: false,
      reason: isSchemaMissing(error.code) ? "schema-missing" : "unavailable",
    };
  }

  if (!data) return { ok: false, reason: "not-found" };
  return { ok: true };
}

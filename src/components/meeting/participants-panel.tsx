"use client";

import {
  Camera,
  CameraOff,
  Check,
  Copy,
  Loader2,
  LockKeyhole,
  Mic,
  MicOff,
  ShieldCheck,
  UserMinus,
  UserX,
  Users,
} from "lucide-react";
import type { RoomMember } from "./types";
import { getInitials } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";
import { isMicrophoneModeratedParticipant } from "./microphone";
import type { WaitingParticipant } from "./types";

type WaitingAction = "admit" | "reject";

export function ParticipantsPanel({
  participants,
  roomName,
  inviteCode,
  onCopyInviteLink,
  onCopyInviteCode,
  isHost,
  isLocked,
  waitingRoomEnabled,
  waitingRoomStatus,
  waitingRequests,
  waitingAction,
  moderationPending,
  muteAllPending,
  onMuteParticipant,
  onRequestUnmute,
  onMuteAll,
  onAdmitWaiting,
  onRejectWaiting,
  onRemoveParticipant,
}: {
  participants: RoomMember[];
  roomName: string;
  inviteCode: string | null;
  onCopyInviteLink: () => void;
  onCopyInviteCode: () => void;
  isHost: boolean;
  isLocked: boolean;
  waitingRoomEnabled: boolean;
  waitingRoomStatus: string;
  waitingRequests: WaitingParticipant[];
  waitingAction: { id: string; action: WaitingAction } | null;
  moderationPending: {
    identity: string;
    action: "mute" | "request-unmute";
  } | null;
  muteAllPending: boolean;
  onMuteParticipant: (identity: string, name: string) => void;
  onRequestUnmute: (identity: string, name: string) => void;
  onMuteAll: () => void;
  onAdmitWaiting: (requestId: string) => void;
  onRejectWaiting: (requestId: string) => void;
  onRemoveParticipant: (identity: string, name: string) => void;
}) {
  const code = inviteCode ?? roomName;

  const ordered = [...participants].sort((first, second) => {
    if (first.isLocal !== second.isLocal) return first.isLocal ? -1 : 1;
    return (first.name || first.identity).localeCompare(
      second.name || second.identity,
    );
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto scrollbar-slim">
      <div className="border-b border-white/10 p-3.5">
        <div className="flex items-center gap-2">
          <span className="inline-flex size-8 items-center justify-center rounded-lg bg-white/[0.06] text-cream-300 ring-1 ring-inset ring-white/10">
            <Copy className="size-3.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-cream-100">
              Invite to this room
            </p>
            <p className="truncate font-mono text-sm font-semibold tracking-[0.18em] text-cream-200">
              {code}
            </p>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onCopyInviteCode}
            className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-brass-400 text-xs font-semibold text-ink-950 transition-colors hover:bg-brass-300"
          >
            <Copy className="size-3.5" aria-hidden="true" />
            Copy code
          </button>
          <button
            type="button"
            onClick={onCopyInviteLink}
            className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.05] text-xs font-medium text-cream-100 transition-colors hover:bg-white/[0.1]"
          >
            <Copy className="size-3.5" aria-hidden="true" />
            Copy link
          </button>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-cream-500">
          Invites work while the room is active.
        </p>
      </div>

      {isHost ? (
        <>
          <div className="border-b border-white/10 p-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="inline-flex size-8 items-center justify-center rounded-lg bg-brass-400/10 text-brass-300 ring-1 ring-inset ring-brass-400/20">
                  <ShieldCheck className="size-3.5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[13px] font-semibold text-cream-100">
                    Waiting room
                  </p>
                  <p className="text-[11px] text-cream-500">
                    {waitingRoomEnabled
                      ? "People need your approval"
                      : "Approval is turned off"}
                  </p>
                </div>
              </div>
              <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-brass-400 px-1.5 text-[11px] font-semibold leading-5 text-ink-950">
                {waitingRequests.length}
              </span>
            </div>

            {isLocked ? (
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-brass-400/20 bg-brass-400/[0.08] px-2.5 py-1.5 text-[11px] font-medium text-brass-200">
                <LockKeyhole className="size-3" aria-hidden="true" />
                Meeting is locked for new participants
              </p>
            ) : null}

            {waitingRoomStatus === "schema-missing" ? (
              <p className="mt-3 rounded-lg border border-danger-500/25 bg-danger-500/10 px-2.5 py-2 text-[11px] leading-relaxed text-danger-400">
                Waiting-room storage isn&apos;t set up. Apply the latest
                Supabase migration to review requests.
              </p>
            ) : null}

            {waitingRoomStatus === "unavailable" ||
            waitingRoomStatus === "not-configured" ? (
              <p className="mt-3 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-2 text-[11px] leading-relaxed text-cream-400">
                We couldn&apos;t load waiting participants. Retrying…
              </p>
            ) : null}

            {waitingRequests.length > 0 ? (
              <ul className="mt-3 space-y-1.5">
                {waitingRequests.map((request) => {
                  const acceptPending =
                    waitingAction?.id === request.id &&
                    waitingAction.action === "admit";
                  const rejectPending =
                    waitingAction?.id === request.id &&
                    waitingAction.action === "reject";
                  const busy = Boolean(waitingAction);

                  return (
                    <li
                      key={request.id}
                      className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5"
                    >
                      <div className="flex items-center gap-2">
                        <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-white/[0.07] text-[11px] font-semibold text-cream-200 ring-1 ring-inset ring-white/10">
                          {getInitials(request.displayName)}
                        </span>
                        <p className="min-w-0 flex-1 truncate text-[13px] font-semibold text-cream-100">
                          {request.displayName}
                        </p>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => onAdmitWaiting(request.id)}
                          disabled={busy}
                          className="inline-flex h-10 items-center justify-center gap-1 rounded-lg bg-sage-500/20 text-[11px] font-semibold text-sage-300 transition-colors hover:bg-sage-500/30 disabled:opacity-50"
                        >
                          {acceptPending ? (
                            <Loader2
                              className="size-3.5 animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <Check className="size-3.5" aria-hidden="true" />
                          )}
                          Admit
                        </button>
                        <button
                          type="button"
                          onClick={() => onRejectWaiting(request.id)}
                          disabled={busy}
                          className="inline-flex h-10 items-center justify-center gap-1 rounded-lg bg-danger-500/15 text-[11px] font-semibold text-danger-400 transition-colors hover:bg-danger-500/25 disabled:opacity-50"
                        >
                          {rejectPending ? (
                            <Loader2
                              className="size-3.5 animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <UserX className="size-3.5" aria-hidden="true" />
                          )}
                          Reject
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : waitingRoomStatus === "ok" ? (
              <p className="mt-3 rounded-lg border border-dashed border-white/10 px-2.5 py-3 text-center text-[11px] text-cream-500">
                No one is waiting right now.
              </p>
            ) : null}
          </div>

          <div className="border-b border-white/10 p-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2">
                <span className="inline-flex size-8 items-center justify-center rounded-lg bg-white/[0.06] text-cream-300 ring-1 ring-inset ring-white/10">
                  <MicOff className="size-3.5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-cream-100">
                    Microphones
                  </p>
                  <p className="text-[11px] text-cream-500">Host controls</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onMuteAll}
                disabled={muteAllPending || ordered.length <= 1}
                className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-danger-500/15 px-2.5 text-[11px] font-semibold text-danger-400 transition-colors hover:bg-danger-500/25 disabled:opacity-45"
              >
                {muteAllPending ? (
                  <Loader2
                    className="size-3.5 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <MicOff className="size-3.5" aria-hidden="true" />
                )}
                Mute all
              </button>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-cream-500">
              Only participants can switch their own mic back on.
            </p>
          </div>
        </>
      ) : null}

      <div className="px-2 py-2">
        <p className="px-2 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-cream-500">
          In the room · {ordered.length}
        </p>
        <ul className="space-y-0.5">
          {ordered.map((participant) => {
            const name = participant.name || participant.identity;
            const microphoneModerated =
              isMicrophoneModeratedParticipant(participant);
            const microphoneOn =
              participant.isMicrophoneEnabled && !microphoneModerated;
            const mutePending =
              moderationPending?.identity === participant.identity &&
              moderationPending.action === "mute";
            const requestPending =
              moderationPending?.identity === participant.identity &&
              moderationPending.action === "request-unmute";
            const moderationBusy = Boolean(moderationPending) || muteAllPending;

            return (
              <li
                key={participant.identity}
                className="flex items-center gap-2.5 rounded-lg px-2 py-2 transition-colors hover:bg-white/[0.04]"
              >
                <span
                  className={cn(
                    "inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-white/[0.07] text-[11px] font-semibold text-cream-200 ring-1 ring-inset",
                    participant.isSpeaking
                      ? "ring-sage-400/60"
                      : "ring-white/10",
                  )}
                >
                  {getInitials(name)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate text-[13px] font-semibold text-cream-100">
                    <span className="truncate">{name}</span>
                    {participant.isLocal ? (
                      <span className="shrink-0 rounded bg-white/10 px-1 py-0.5 text-[11px] font-medium uppercase tracking-wide text-cream-400">
                        You
                      </span>
                    ) : null}
                    {isHost && participant.isLocal ? (
                      <span className="shrink-0 rounded bg-brass-400/20 px-1 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-brass-300">
                        Host
                      </span>
                    ) : null}
                  </p>
                  <p className="text-[11px] text-cream-500">
                    {participant.isSpeaking
                      ? "Speaking"
                      : microphoneModerated
                        ? "Muted by host"
                        : participant.isLocal
                          ? "Connected"
                          : participant.isMicrophoneEnabled
                            ? "Listening"
                            : "Microphone off"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <span
                    className={cn(
                      "inline-flex size-6 items-center justify-center rounded-md",
                      microphoneOn
                        ? "text-cream-400"
                        : "bg-danger-500/10 text-danger-400",
                    )}
                    title={
                      microphoneModerated
                        ? "Microphone muted by host"
                        : participant.isMicrophoneEnabled
                          ? "Microphone on"
                          : "Microphone muted"
                    }
                  >
                    {microphoneOn ? (
                      <Mic className="size-3.5" aria-hidden="true" />
                    ) : (
                      <MicOff className="size-3.5" aria-hidden="true" />
                    )}
                  </span>
                  <span
                    className={cn(
                      "inline-flex size-6 items-center justify-center rounded-md",
                      participant.isCameraEnabled
                        ? "text-cream-400"
                        : "bg-white/[0.04] text-cream-500",
                    )}
                    title={
                      participant.isCameraEnabled ? "Camera on" : "Camera off"
                    }
                  >
                    {participant.isCameraEnabled ? (
                      <Camera className="size-3.5" aria-hidden="true" />
                    ) : (
                      <CameraOff className="size-3.5" aria-hidden="true" />
                    )}
                  </span>
                  {isHost && !participant.isLocal ? (
                    <>
                      {microphoneOn ? (
                        <button
                          type="button"
                          onClick={() =>
                            onMuteParticipant(participant.identity, name)
                          }
                          disabled={moderationBusy}
                          className="inline-flex size-9 items-center justify-center rounded-lg bg-white/5 text-cream-300 transition-colors hover:bg-danger-500/15 hover:text-danger-400 disabled:opacity-45"
                          title={`Mute ${name}'s microphone`}
                          aria-label={`Mute ${name}'s microphone`}
                        >
                          {mutePending ? (
                            <Loader2
                              className="size-3.5 animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <MicOff className="size-3.5" aria-hidden="true" />
                          )}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onRequestUnmute(participant.identity, name)
                          }
                          disabled={moderationBusy}
                          className="inline-flex size-9 items-center justify-center rounded-lg bg-white/5 text-cream-300 transition-colors hover:bg-sage-500/15 hover:text-sage-300 disabled:opacity-45"
                          title={`Ask ${name} to unmute`}
                          aria-label={`Ask ${name} to unmute`}
                        >
                          {requestPending ? (
                            <Loader2
                              className="size-3.5 animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <Mic className="size-3.5" aria-hidden="true" />
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onRemoveParticipant(participant.identity, name)
                        }
                        className="inline-flex size-9 items-center justify-center rounded-lg bg-white/5 text-cream-300 transition-colors hover:bg-danger-500/15 hover:text-danger-400"
                        title={`Remove ${name} from the meeting`}
                        aria-label={`Remove ${name} from the meeting`}
                      >
                        <UserMinus className="size-3.5" aria-hidden="true" />
                      </button>
                    </>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
        {ordered.length === 0 ? (
          <p className="px-2 py-6 text-center text-[11px] text-cream-500">
            <Users
              className="mx-auto mb-2 size-4 text-cream-600"
              aria-hidden="true"
            />
            Waiting for participants to connect…
          </p>
        ) : null}
      </div>
    </div>
  );
}

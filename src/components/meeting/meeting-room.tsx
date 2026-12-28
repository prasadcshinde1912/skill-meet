"use client";

import * as React from "react";
import {
  AlertTriangle,
  LockKeyhole,
  Mic,
  MicOff,
  PhoneOff,
  ShieldAlert,
  UserMinus,
  WifiOff,
  X,
} from "lucide-react";
import {
  useLocalParticipant,
  useChat,
  useConnectionState,
  useParticipants,
  useRoomContext,
} from "@livekit/components-react";
import { ConnectionState, RoomEvent } from "livekit-client";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { parseApiError } from "@/lib/api/errors";
import { fetchWithTimeout } from "@/lib/client/fetch-with-timeout";
import {
  MEETING_MODERATION_TOPIC,
  parseMeetingModerationMessage,
} from "@/lib/meetings/moderation";
import { ControlBar } from "./control-bar";
import { InviteDialog } from "./invite-dialog";
import { MeetingHeader } from "./meeting-header";
import {
  describeMicrophoneError,
  isMicrophoneModeratedParticipant,
  requestMicrophoneAccess,
} from "./microphone";
import { NoticeToast } from "./notice-toast";
import { SidePanel } from "./side-panel";
import { VideoGrid } from "./video-grid";
import type { MeetingPanel, WaitingParticipant } from "./types";

type WaitingAction = "admit" | "reject";

// A stalled host poll must not stop the loop: without a deadline the next
// refresh is never scheduled and new waiting requests stay invisible.
const HOST_POLL_TIMEOUT_MS = 10_000;
const HOST_ACTION_TIMEOUT_MS = 15_000;

type RemoveTarget = {
  identity: string;
  name: string;
};

function isWaitingParticipant(value: unknown): value is WaitingParticipant {
  if (!value || typeof value !== "object") return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.id === "string" &&
    typeof entry.displayName === "string" &&
    typeof entry.createdAt === "string"
  );
}

async function writeClipboard(value: string) {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(value);
    return;
  }
  throw new Error("Clipboard is not available.");
}

import type { RoomMember, MediaControls, RoomMessage } from "./types";
export type RoomProps = {
  title: string;
  roomName: string;
  inviteCode: string | null;
  isHost: boolean;
  isLocked: boolean;
  waitingRoomEnabled: boolean;
  mediaWarning: string | null;
  onDismissMediaWarning: () => void;
};
export function MeetingRoom(props: RoomProps) {
  const room = useRoomContext();
  useLocalParticipant();
  const participants = useParticipants();
  const connectionState = useConnectionState();
  const chat = useChat();
  const subscribe = React.useCallback(
    (
      handler: (
        payload: Uint8Array,
        sender?: unknown,
        kind?: unknown,
        topic?: string,
      ) => void,
    ) => {
      room.on(RoomEvent.DataReceived, handler);
      return () => {
        room.off(RoomEvent.DataReceived, handler);
      };
    },
    [room],
  );
  return (
    <RoomView
      {...props}
      participants={participants}
      connectionState={connectionState}
      chat={chat}
      local={room.localParticipant}
      subscribe={subscribe}
      disconnect={() => room.disconnect()}
      grid={<VideoGrid />}
    />
  );
}
export function RoomView({
  participants,
  connectionState,
  chat,
  local,
  subscribe,
  disconnect,
  grid,
  title,
  roomName,
  inviteCode,
  isHost,
  isLocked: initialIsLocked,
  waitingRoomEnabled: initialWaitingRoomEnabled,
  mediaWarning,
  onDismissMediaWarning,
}: RoomProps & {
  participants: RoomMember[];
  connectionState: ConnectionState;
  chat: {
    chatMessages: RoomMessage[];
    send: (text: string) => Promise<unknown>;
    isSending: boolean;
  };
  local: MediaControls;
  subscribe: (
    handler: (
      payload: Uint8Array,
      sender?: unknown,
      kind?: unknown,
      topic?: string,
    ) => void,
  ) => () => void;
  disconnect: () => void;
  grid: React.ReactNode;
}) {
  const [panel, setPanel] = React.useState<MeetingPanel | null>(null);
  const [readCount, setReadCount] = React.useState(0);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [leaveOpen, setLeaveOpen] = React.useState(false);
  const [inviteOpen, setInviteOpen] = React.useState(false);

  const [isLocked, setIsLocked] = React.useState(initialIsLocked);
  const [waitingRoomEnabled, setWaitingRoomEnabled] = React.useState(
    initialWaitingRoomEnabled,
  );
  const [waitingRequests, setWaitingRequests] = React.useState<
    WaitingParticipant[]
  >([]);
  const [waitingRoomStatus, setWaitingRoomStatus] =
    React.useState<string>("unknown");
  const [hostSyncError, setHostSyncError] = React.useState<string | null>(null);
  const [lockPending, setLockPending] = React.useState(false);
  const [waitingAction, setWaitingAction] = React.useState<{
    id: string;
    action: WaitingAction;
  } | null>(null);

  const [removeTarget, setRemoveTarget] = React.useState<RemoveTarget | null>(
    null,
  );
  const [removeError, setRemoveError] = React.useState<string | null>(null);
  const [removing, setRemoving] = React.useState(false);

  const [moderationPending, setModerationPending] = React.useState<{
    identity: string;
    action: "mute" | "request-unmute";
  } | null>(null);
  const [muteAllPending, setMuteAllPending] = React.useState(false);
  const [unmuteRequest, setUnmuteRequest] = React.useState<{
    requestedBy: string;
  } | null>(null);
  const [unmutePending, setUnmutePending] = React.useState(false);

  const localParticipant = participants.find(
    (participant) => participant.isLocal,
  );
  const isMicrophoneModerated = localParticipant
    ? isMicrophoneModeratedParticipant(localParticipant)
    : false;

  const unreadCount =
    panel === "chat" ? 0 : Math.max(0, chat.chatMessages.length - readCount);

  React.useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // Host moderation notices arrive over the LiveKit data channel and are
  // addressed to this participant only. They never change the local mic
  // permission by themselves; the guest must explicitly accept an unmute.
  React.useEffect(() => {
    function handleModerationData(
      payload: Uint8Array,
      sender?: unknown,
      _kind?: unknown,
      topic?: string,
    ) {
      // Only the server can address a participant directly. Ignoring
      // participant-originated packets stops another guest from spoofing a
      // "the host asked you to unmute" notice.
      if (sender) return;
      if (topic !== MEETING_MODERATION_TOPIC) return;

      const message = parseMeetingModerationMessage(payload);
      if (!message || message.roomName !== roomName) return;

      if (message.type === "unmute-request") {
        setUnmuteRequest({ requestedBy: message.requestedBy });
        setNotice("The host asked you to unmute your microphone.");
      } else {
        setNotice("The host muted your microphone.");
      }
    }

    return subscribe(handleModerationData);
  }, [subscribe, roomName]);

  // A host mute revokes microphone permission, so an open unmute prompt would
  // only fail. Hide it while the participant is moderated; the message flow
  // re-sends a fresh request when the host allows the microphone again.

  const inviteUrl = React.useMemo(() => {
    const path = `/meeting/${encodeURIComponent(roomName)}`;
    return typeof window === "undefined"
      ? path
      : `${window.location.origin}${path}`;
  }, [roomName]);

  // New rooms always have a short code. Legacy rooms keep working by falling
  // back to the room name until the migration supplies one.
  const displayInviteCode = inviteCode ?? roomName;

  // Host-only polling for waiting participants and lock state. Every action is
  // still re-authorized by the server; this state only drives the UI.
  React.useEffect(() => {
    if (!isHost) return;

    let cancelled = false;
    let timer: number | undefined;

    async function load() {
      try {
        const response = await fetchWithTimeout(
          `/api/meetings/${encodeURIComponent(roomName)}/moderation`,
          { cache: "no-store" },
          HOST_POLL_TIMEOUT_MS,
        );

        if (cancelled) return;

        if (!response.ok) {
          setHostSyncError("Host controls are reconnecting…");
        } else {
          const data = (await response.json()) as {
            isLocked?: unknown;
            waitingRoomEnabled?: unknown;
            waitingRoomStatus?: unknown;
            waitingRequests?: unknown;
          };

          if (cancelled) return;

          if (typeof data.isLocked === "boolean") setIsLocked(data.isLocked);
          if (typeof data.waitingRoomEnabled === "boolean") {
            setWaitingRoomEnabled(data.waitingRoomEnabled);
          }
          if (typeof data.waitingRoomStatus === "string") {
            setWaitingRoomStatus(data.waitingRoomStatus);
          }
          if (Array.isArray(data.waitingRequests)) {
            setWaitingRequests(
              data.waitingRequests.filter(isWaitingParticipant),
            );
          }
          setHostSyncError(null);
        }
      } catch {
        if (!cancelled) setHostSyncError("Host controls are reconnecting…");
      }

      if (!cancelled) {
        timer = window.setTimeout(() => {
          void load();
        }, 3000);
      }
    }

    void load();

    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [isHost, roomName]);

  async function runModeration(body: Record<string, unknown>) {
    const response = await fetchWithTimeout(
      `/api/meetings/${encodeURIComponent(roomName)}/moderation`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
      HOST_ACTION_TIMEOUT_MS,
    );

    if (!response.ok) {
      throw new Error((await parseApiError(response)).message);
    }

    return (await response.json()) as {
      ok?: boolean;
      isLocked?: unknown;
      waitingRoomEnabled?: unknown;
      mutedCount?: unknown;
      failedCount?: unknown;
      remaining?: string[];
    };
  }

  async function toggleLock() {
    if (lockPending) return;
    setLockPending(true);

    try {
      const data = await runModeration({
        action: isLocked ? "unlock" : "lock",
      });
      const nextLocked =
        typeof data.isLocked === "boolean" ? data.isLocked : !isLocked;
      setIsLocked(nextLocked);
      setNotice(
        nextLocked
          ? "Meeting locked. New participants can't join; everyone already here stays connected."
          : "Meeting unlocked. New participants can join again.",
      );
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "We couldn't change the lock state. Try again.",
      );
    } finally {
      setLockPending(false);
    }
  }

  async function decideWaiting(action: WaitingAction, requestId: string) {
    if (waitingAction) return;
    setWaitingAction({ id: requestId, action });

    try {
      await runModeration({ action, requestId });
      setWaitingRequests((current) =>
        current.filter((request) => request.id !== requestId),
      );
      setNotice(
        action === "admit"
          ? "Participant admitted. They'll connect in a moment."
          : "Waiting-room request rejected.",
      );
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "We couldn't update that request. Try again.",
      );
    } finally {
      setWaitingAction(null);
    }
  }

  function requestRemove(identity: string, name: string) {
    setRemoveError(null);
    setRemoveTarget({ identity, name });
  }

  async function confirmRemove() {
    if (!removeTarget || removing) return;
    setRemoving(true);
    setRemoveError(null);

    try {
      await runModeration({
        action: "remove",
        identity: removeTarget.identity,
      });
      setNotice(`${removeTarget.name} was removed from the meeting.`);
      setRemoveTarget(null);
      setRemoveError(null);
    } catch (error) {
      setRemoveError(
        error instanceof Error
          ? error.message
          : "We couldn't remove that participant. Try again.",
      );
    } finally {
      setRemoving(false);
    }
  }

  async function muteParticipant(identity: string, name: string) {
    if (moderationPending || muteAllPending) return;
    setModerationPending({ identity, action: "mute" });

    try {
      await runModeration({ action: "mute-participant", identity });
      setNotice(`${name}'s microphone was muted.`);
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "We couldn't mute that participant. Try again.",
      );
    } finally {
      setModerationPending(null);
    }
  }

  async function requestUnmute(identity: string, name: string) {
    if (moderationPending || muteAllPending) return;
    setModerationPending({ identity, action: "request-unmute" });

    try {
      await runModeration({ action: "request-unmute", identity });
      setNotice(`Sent ${name} an unmute request.`);
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "We couldn't send that unmute request. Try again.",
      );
    } finally {
      setModerationPending(null);
    }
  }

  async function muteAllParticipants() {
    if (muteAllPending || moderationPending) return;
    setMuteAllPending(true);

    try {
      let mutedCount = 0;
      let failedCount = 0;
      let remaining: string[] | undefined;
      do {
        const data = await runModeration({ action: "mute-all", remaining });
        mutedCount += typeof data.mutedCount === "number" ? data.mutedCount : 0;
        failedCount +=
          typeof data.failedCount === "number" ? data.failedCount : 0;
        remaining = data.remaining;
      } while (remaining?.length);

      if (mutedCount === 0 && failedCount === 0) {
        setNotice("No other participants are connected right now.");
      } else if (failedCount > 0) {
        setNotice(
          `Muted ${mutedCount} participant${mutedCount === 1 ? "" : "s"}. ${failedCount} couldn't be muted.`,
        );
      } else {
        setNotice(
          `Muted ${mutedCount} participant${mutedCount === 1 ? "" : "s"}.`,
        );
      }
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "We couldn't mute everyone. Try again.",
      );
    } finally {
      setMuteAllPending(false);
    }
  }

  async function acceptUnmuteRequest() {
    if (unmutePending) return;
    setUnmutePending(true);

    try {
      const access = await requestMicrophoneAccess();
      if (!access.ok) {
        setNotice(access.message);
        return;
      }

      await local.setMicrophoneEnabled(true);
      // LiveKit can resolve without a publication when a pending publish for
      // the same source times out. Confirm the live state before closing the
      // prompt or claiming the microphone is on.
      if (!local.isMicrophoneEnabled) {
        setNotice(
          "Your microphone is still starting. If it doesn't turn on in a moment, check your browser permissions and device, then try again.",
        );
        return;
      }

      setUnmuteRequest(null);
      setNotice("Microphone on.");
    } catch (error) {
      setNotice(describeMicrophoneError(error).message);
    } finally {
      setUnmutePending(false);
    }
  }

  const copyInviteCode = React.useCallback(async () => {
    try {
      await writeClipboard(displayInviteCode);
      setNotice("Invite code copied!");
    } catch {
      setNotice(
        "Copy failed. Select the invite code and copy it manually, or use the invite link.",
      );
    }
  }, [displayInviteCode]);

  const copyInviteLink = React.useCallback(async () => {
    try {
      const url = `${window.location.origin}/meeting/${encodeURIComponent(roomName)}`;
      await writeClipboard(url);
      setNotice("Invite link copied to clipboard.");
    } catch {
      setNotice(
        "Copy failed. You can copy the room URL from your browser's address bar.",
      );
    }
  }, [roomName]);

  const isReconnecting =
    connectionState === ConnectionState.Reconnecting ||
    connectionState === ConnectionState.SignalReconnecting;

  function openPanel(next: MeetingPanel) {
    if (panel === "chat") {
      setReadCount(chat.chatMessages.length);
    }
    setPanel(next);
    if (next === "chat") setReadCount(chat.chatMessages.length);
  }

  function closePanel() {
    if (panel === "chat") setReadCount(chat.chatMessages.length);
    setPanel(null);
  }

  function togglePanel(next: MeetingPanel) {
    if (panel === next) {
      closePanel();
      return;
    }
    openPanel(next);
  }

  function confirmLeave() {
    setLeaveOpen(false);
    disconnect();
  }

  return (
    <div className="meeting-surface flex h-dvh flex-col overflow-hidden text-cream-50">
      <MeetingHeader
        connectionState={connectionState}
        title={title}
        roomName={roomName}
        participantCount={participants.length}
        isLocked={isLocked}
        onInvite={() => setInviteOpen(true)}
      />

      {isReconnecting ? (
        <div
          role="status"
          className="flex shrink-0 items-center justify-center gap-2 border-b border-brass-400/20 bg-brass-400/10 px-4 py-2 text-[11px] font-medium text-brass-200"
        >
          <WifiOff className="size-3.5" aria-hidden="true" />
          Connection lost — reconnecting. Media may pause briefly.
        </div>
      ) : null}

      {isLocked ? (
        <div
          role="status"
          className="flex shrink-0 items-center justify-center gap-2 border-b border-brass-400/20 bg-brass-400/[0.08] px-4 py-2 text-[11px] font-medium text-brass-200"
        >
          <LockKeyhole className="size-3.5" aria-hidden="true" />
          Meeting locked — new participants can&apos;t join. Existing
          participants stay connected.
        </div>
      ) : null}

      {isHost && hostSyncError ? (
        <div
          role="status"
          className="flex shrink-0 items-center justify-center gap-2 border-b border-white/10 bg-white/[0.04] px-4 py-2 text-[11px] font-medium text-cream-300"
        >
          <ShieldAlert className="size-3.5" aria-hidden="true" />
          {hostSyncError}
        </div>
      ) : null}

      {mediaWarning ? (
        <div
          role="alert"
          className="flex shrink-0 items-start gap-2 border-b border-brass-400/20 bg-brass-400/[0.08] px-3 py-2 text-[11px] leading-relaxed text-brass-200 sm:px-5"
        >
          <AlertTriangle
            className="mt-0.5 size-3.5 shrink-0"
            aria-hidden="true"
          />
          <p className="min-w-0 flex-1">{mediaWarning}</p>
          <button
            type="button"
            onClick={onDismissMediaWarning}
            className="inline-flex size-5 shrink-0 items-center justify-center rounded text-brass-300 transition-colors hover:bg-white/10"
            aria-label="Dismiss device notice"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <div className="relative flex min-h-0 flex-1">
        <main
          id="main-content"
          className="flex min-h-0 min-w-0 flex-1 flex-col p-2 sm:p-4"
        >
          {grid}
        </main>

        {panel ? (
          <>
            <button
              type="button"
              onClick={closePanel}
              className="fixed inset-0 z-30 cursor-default bg-ink-950/70 backdrop-blur-sm lg:hidden"
              aria-label="Close room panel"
              tabIndex={-1}
            />

            <aside
              aria-label="Meeting panel"
              className="fixed inset-y-0 right-0 animate-fade-in z-40 flex w-full max-w-sm flex-col border-l border-white/10 bg-ink-900 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] shadow-lift lg:static lg:z-auto lg:w-[350px] lg:max-w-none lg:pb-0 lg:pt-0 lg:shadow-none xl:w-[380px]"
            >
              <SidePanel
                active={panel}
                onSelect={openPanel}
                onClose={closePanel}
                participants={participants}
                roomName={roomName}
                inviteCode={inviteCode}
                onCopyInviteLink={copyInviteLink}
                onCopyInviteCode={copyInviteCode}
                messages={chat.chatMessages}
                onSend={chat.send}
                isSending={chat.isSending}
                unreadCount={unreadCount}
                isHost={isHost}
                isLocked={isLocked}
                waitingRoomEnabled={waitingRoomEnabled}
                waitingRoomStatus={waitingRoomStatus}
                waitingRequests={waitingRequests}
                waitingAction={waitingAction}
                onAdmitWaiting={(requestId) =>
                  void decideWaiting("admit", requestId)
                }
                onRejectWaiting={(requestId) =>
                  void decideWaiting("reject", requestId)
                }
                moderationPending={moderationPending}
                muteAllPending={muteAllPending}
                onMuteParticipant={(identity, name) =>
                  void muteParticipant(identity, name)
                }
                onRequestUnmute={(identity, name) =>
                  void requestUnmute(identity, name)
                }
                onMuteAll={() => void muteAllParticipants()}
                onRemoveParticipant={requestRemove}
              />
            </aside>
          </>
        ) : null}
      </div>

      <div className="relative z-20 shrink-0 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1 sm:px-4 sm:pb-4 sm:pt-2">
        <ControlBar
          localParticipant={local}
          panel={panel}
          unreadCount={unreadCount}
          waitingCount={waitingRequests.length}
          isHost={isHost}
          isMicrophoneModerated={isMicrophoneModerated}
          isLocked={isLocked}
          lockPending={lockPending}
          onToggleLock={toggleLock}
          onTogglePeople={() => togglePanel("people")}
          onToggleChat={() => togglePanel("chat")}
          onLeave={() => setLeaveOpen(true)}
          onNotice={setNotice}
        />
      </div>

      <InviteDialog
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        inviteCode={inviteCode}
        roomName={roomName}
        inviteUrl={inviteUrl}
        onCopyCode={() => void copyInviteCode()}
        onCopyLink={() => void copyInviteLink()}
      />

      <Modal
        open={Boolean(unmuteRequest) && !isMicrophoneModerated}
        onClose={() => {
          if (unmutePending) return;
          setUnmuteRequest(null);
        }}
        title="Unmute your microphone?"
        description={
          unmuteRequest
            ? `${unmuteRequest.requestedBy} asked you to unmute. Your microphone stays off until you choose.`
            : undefined
        }
      >
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            variant="darkGhost"
            onClick={() => setUnmuteRequest(null)}
            disabled={unmutePending}
          >
            <MicOff className="size-4" aria-hidden="true" />
            Stay muted
          </Button>
          <Button
            variant="brand"
            onClick={() => void acceptUnmuteRequest()}
            loading={unmutePending}
            disabled={unmutePending}
          >
            <Mic className="size-4" aria-hidden="true" />
            Unmute microphone
          </Button>
        </div>
      </Modal>

      <Modal
        open={leaveOpen}
        onClose={() => setLeaveOpen(false)}
        title="Leave this meeting?"
        description="Your camera and microphone will stop. Chat history is not saved after the room closes."
      >
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="darkGhost" onClick={() => setLeaveOpen(false)}>
            Stay in room
          </Button>
          <Button variant="danger" onClick={confirmLeave}>
            <PhoneOff className="size-4" aria-hidden="true" />
            Leave meeting
          </Button>
        </div>
      </Modal>

      <Modal
        open={Boolean(removeTarget)}
        onClose={() => {
          if (removing) return;
          setRemoveTarget(null);
          setRemoveError(null);
        }}
        title="Remove participant?"
        description={
          removeTarget
            ? `${removeTarget.name} will be disconnected from this meeting and their current token will be revoked.`
            : undefined
        }
      >
        {removeError ? (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2.5 rounded-xl border border-danger-500/30 bg-danger-500/10 px-3.5 py-3 text-[12px] leading-relaxed text-danger-400"
          >
            <AlertTriangle
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <span>{removeError}</span>
          </div>
        ) : null}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            variant="darkGhost"
            onClick={() => {
              setRemoveTarget(null);
              setRemoveError(null);
            }}
            disabled={removing}
          >
            Keep in meeting
          </Button>
          <Button
            variant="danger"
            onClick={confirmRemove}
            loading={removing}
            disabled={removing}
          >
            <UserMinus className="size-4" aria-hidden="true" />
            Remove participant
          </Button>
        </div>
      </Modal>

      {notice ? <NoticeToast message={notice} /> : null}
    </div>
  );
}

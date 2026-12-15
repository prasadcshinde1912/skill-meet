"use client";

import * as React from "react";
import {
  Loader2,
  Lock,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  ScreenShare,
  ScreenShareOff,
  Unlock,
  Users,
  Video,
  VideoOff,
} from "lucide-react";
import { useLocalParticipant } from "@livekit/components-react";
import { ParticipantEvent } from "livekit-client";
import { cn } from "@/lib/utils/cn";
import {
  ScreenShareDialog,
  type ScreenShareRequest,
} from "./screen-share-dialog";
import { describeMicrophoneError, requestMicrophoneAccess } from "./microphone";
import {
  buildScreenShareOptions,
  describeScreenShareError,
  getScreenShareSupport,
  isScreenShareCancellation,
} from "./screen-share-options";

type PendingAction = "mic" | "camera" | "screen" | null;

export function ControlBar({
  panel,
  unreadCount,
  waitingCount,
  isHost,
  isMicrophoneModerated,
  isLocked,
  lockPending,
  onToggleLock,
  onTogglePeople,
  onToggleChat,
  onLeave,
  onNotice,
}: {
  panel: "people" | "chat" | null;
  unreadCount: number;
  waitingCount: number;
  isHost: boolean;
  isMicrophoneModerated: boolean;
  isLocked: boolean;
  lockPending: boolean;
  onToggleLock: () => void;
  onTogglePeople: () => void;
  onToggleChat: () => void;
  onLeave: () => void;
  onNotice: (message: string) => void;
}) {
  const {
    localParticipant,
    isMicrophoneEnabled,
    isCameraEnabled,
    isScreenShareEnabled,
  } = useLocalParticipant();
  const [pending, setPending] = React.useState<PendingAction>(null);
  // This component is only mounted inside the client-only meeting stage.
  const [shareSupport] = React.useState(getScreenShareSupport);
  const [shareDialogOpen, setShareDialogOpen] = React.useState(false);
  const [shareError, setShareError] = React.useState<string | null>(null);
  // `pending` is React state and therefore only updates on the next render.
  // A rapid double submit/click can still enter this handler twice before that
  // happens. This ref is an immediate, synchronous guard so one intentional
  // request can dispatch exactly one `setScreenShareEnabled` call (and thus at
  // most one native picker).
  const screenActionRef = React.useRef<"idle" | "starting" | "stopping">(
    "idle",
  );
  // Synchronous guard for the device buttons. `pending` only updates after a
  // render, so two clicks in the same frame could otherwise start two
  // conflicting publish operations (for example enable then disable).
  const deviceActionRef = React.useRef<"idle" | "mic" | "camera">("idle");

  // The custom dialog is only a preference step. Once LiveKit has actually
  // published a screen-share track, the native picker is done: close the
  // custom dialog so it can never be mistaken for another request. Subscribe
  // to the participant's real publication events instead of guessing from an
  // asynchronously updated React value.
  React.useEffect(() => {
    const closeWhenSharing = () => {
      if (!localParticipant.isScreenShareEnabled) return;
      setShareDialogOpen(false);
      setShareError(null);
    };

    localParticipant.on(ParticipantEvent.LocalTrackPublished, closeWhenSharing);
    return () => {
      localParticipant.off(
        ParticipantEvent.LocalTrackPublished,
        closeWhenSharing,
      );
    };
  }, [localParticipant]);

  async function toggleMicrophone() {
    if (pending || deviceActionRef.current !== "idle") return;

    if (isMicrophoneModerated) {
      onNotice(
        "Your microphone is muted by the host. Wait for the host to send you an unmute request.",
      );
      return;
    }

    // Read LiveKit's live publication state instead of a React value that may
    // still be catching up after a permission prompt or reconnect.
    const shouldEnable = !localParticipant.isMicrophoneEnabled;
    deviceActionRef.current = "mic";
    setPending("mic");

    try {
      if (shouldEnable) {
        // Request inside the click gesture so the browser accepts the capture
        // request, then let LiveKit publish its own track.
        const access = await requestMicrophoneAccess();
        if (!access.ok) {
          onNotice(access.message);
          return;
        }
      }

      await localParticipant.setMicrophoneEnabled(shouldEnable);

      // LiveKit returns `undefined` when a pending publication of the same
      // source outlives its wait window. The UI must never silently claim the
      // change succeeded, so confirm the live publication state.
      if (shouldEnable && !localParticipant.isMicrophoneEnabled) {
        onNotice(
          "Your microphone is still starting. If it doesn't turn on in a moment, check your browser permissions and device, then try again.",
        );
      } else if (!shouldEnable && localParticipant.isMicrophoneEnabled) {
        onNotice(
          "Your microphone is still on. Try again, or check that no other app is using it.",
        );
      }
    } catch (error) {
      onNotice(describeMicrophoneError(error).message);
    } finally {
      deviceActionRef.current = "idle";
      setPending(null);
    }
  }

  async function toggleCamera() {
    if (pending || deviceActionRef.current !== "idle") return;

    const shouldEnable = !localParticipant.isCameraEnabled;
    deviceActionRef.current = "camera";
    setPending("camera");

    try {
      await localParticipant.setCameraEnabled(shouldEnable);

      if (shouldEnable && !localParticipant.isCameraEnabled) {
        onNotice(
          "Your camera is still starting. If it doesn't turn on in a moment, check your browser permissions and device, then try again.",
        );
      } else if (!shouldEnable && localParticipant.isCameraEnabled) {
        onNotice(
          "Your camera is still on. Try again, or check that no other app is using it.",
        );
      }
    } catch {
      onNotice(
        "Camera access was blocked or unavailable. Check your browser permissions and device, then try again.",
      );
    } finally {
      deviceActionRef.current = "idle";
      setPending(null);
    }
  }

  function isScreenShareActive() {
    // LiveKit is authoritative (it reads the published track), while the hook
    // value keeps the UI in sync and covers any brief publication-event lag.
    return isScreenShareEnabled || localParticipant.isScreenShareEnabled;
  }

  function openScreenShareDialog() {
    if (pending || screenActionRef.current !== "idle") return;
    // Never open a new source picker while LiveKit already has a published
    // screen-share track. The control button should be a stop action then.
    if (isScreenShareActive()) return;
    setShareError(null);
    setShareDialogOpen(true);
  }

  function closeScreenShareDialog() {
    if (screenActionRef.current !== "idle") return;
    setShareDialogOpen(false);
    setShareError(null);
  }

  async function startScreenShare({
    surface,
    includeAudio,
  }: ScreenShareRequest) {
    // Synchronous re-entry guard: a second submit before React re-renders must
    // not ask the browser/Hyprland portal for another capture stream.
    if (screenActionRef.current !== "idle" || pending) return;
    // Defensive: if a share became active between opening the dialog and
    // submitting (for example via a browser-level resume), do not start a
    // second publication.
    if (isScreenShareActive()) {
      setShareDialogOpen(false);
      setShareError(null);
      return;
    }

    screenActionRef.current = "starting";
    setPending("screen");
    setShareError(null);

    try {
      const publication = await localParticipant.setScreenShareEnabled(
        true,
        buildScreenShareOptions(surface, includeAudio, shareSupport),
      );

      if (!publication) {
        setShareError(
          "Screen sharing couldn't start. Choose a source again when you're ready.",
        );
        return;
      }

      setShareDialogOpen(false);
    } catch (error) {
      if (isScreenShareCancellation(error)) {
        // Dismissing the native picker is a normal way to return to the
        // meeting. Close our dialog, show no error, and never call
        // setScreenShareEnabled(false) here — that would stop an existing,
        // unrelated screen share.
        setShareDialogOpen(false);
        setShareError(null);
      } else {
        setShareError(describeScreenShareError(error));
      }
    } finally {
      screenActionRef.current = "idle";
      setPending(null);
    }
  }

  async function stopScreenShare() {
    if (screenActionRef.current !== "idle" || pending) return;

    screenActionRef.current = "stopping";
    setPending("screen");

    try {
      await localParticipant.setScreenShareEnabled(false);
    } catch {
      onNotice(
        "Screen sharing couldn't be stopped. Try the stop control in your browser's sharing bar.",
      );
    } finally {
      screenActionRef.current = "idle";
      setPending(null);
    }
  }

  function toggleScreenShare() {
    if (pending || screenActionRef.current !== "idle") return;

    // Read LiveKit's publication state (plus the synced hook value) instead of
    // relying on an asynchronously updated React value. This makes the
    // active-sharing button deterministic: it stops the existing share and
    // never reopens the picker.
    if (isScreenShareActive()) {
      void stopScreenShare();
      return;
    }

    openScreenShareDialog();
  }

  return (
    <>
      <div className="flex flex-col items-center">
        {isMicrophoneModerated ? (
          <div
            role="status"
            className="mb-2 inline-flex items-center gap-2 rounded-full border border-danger-500/30 bg-danger-500/10 px-2.5 py-1 text-[11px] font-medium text-danger-400 sm:gap-2.5 sm:px-3 sm:py-1.5"
          >
            <MicOff className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">
              Your microphone is muted by the host
            </span>
            <span className="sm:hidden">Muted by host</span>
          </div>
        ) : null}

        {isScreenShareEnabled ? (
          <ScreenShareStatus
            pending={pending === "screen"}
            onStop={() => void stopScreenShare()}
          />
        ) : null}

        <div className="flex items-center gap-0.5 rounded-2xl border border-white/10 glass-dark p-1 shadow-lift sm:gap-1.5 sm:p-2">
          <ControlButton
            label={
              isMicrophoneModerated
                ? "Microphone muted by host"
                : isMicrophoneEnabled
                  ? "Mute microphone"
                  : "Unmute microphone"
            }
            icon={isMicrophoneEnabled && !isMicrophoneModerated ? Mic : MicOff}
            onClick={() => void toggleMicrophone()}
            loading={pending === "mic"}
            pressed={isMicrophoneEnabled && !isMicrophoneModerated}
            tone={
              isMicrophoneEnabled && !isMicrophoneModerated ? "default" : "off"
            }
            disabled={isMicrophoneModerated}
          />
          <ControlButton
            label={isCameraEnabled ? "Turn camera off" : "Turn camera on"}
            icon={isCameraEnabled ? Video : VideoOff}
            onClick={toggleCamera}
            loading={pending === "camera"}
            pressed={isCameraEnabled}
            tone={isCameraEnabled ? "default" : "off"}
          />
          <ControlButton
            label={
              !shareSupport.available
                ? "Screen sharing is not supported in this browser"
                : isScreenShareEnabled
                  ? "Stop sharing your screen"
                  : "Share your screen"
            }
            icon={isScreenShareEnabled ? ScreenShareOff : ScreenShare}
            onClick={toggleScreenShare}
            loading={pending === "screen"}
            pressed={isScreenShareEnabled}
            tone={isScreenShareEnabled ? "active" : "default"}
            disabled={!shareSupport.available || pending === "screen"}
          />

          {isHost ? (
            <ControlButton
              label={isLocked ? "Unlock meeting" : "Lock meeting"}
              icon={isLocked ? Lock : Unlock}
              onClick={onToggleLock}
              loading={lockPending}
              pressed={isLocked}
              tone={isLocked ? "active" : "default"}
            />
          ) : null}

          <span className="mx-0.5 h-6 w-px bg-white/10" aria-hidden="true" />

          <ControlButton
            label="Show participants"
            icon={Users}
            onClick={onTogglePeople}
            pressed={panel === "people"}
            tone={panel === "people" ? "panel" : "default"}
            badge={waitingCount}
          />
          <ControlButton
            label="Show chat"
            icon={MessageSquare}
            onClick={onToggleChat}
            pressed={panel === "chat"}
            tone={panel === "chat" ? "panel" : "default"}
            badge={unreadCount}
          />

          <span className="mx-0.5 h-6 w-px bg-white/10" aria-hidden="true" />

          <button
            type="button"
            onClick={onLeave}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-danger-500 px-2.5 text-[13px] font-medium text-white transition-colors hover:bg-danger-600 min-[360px]:h-10 min-[360px]:px-3 sm:h-11 sm:px-4"
            aria-label="Leave meeting"
          >
            <PhoneOff className="size-[18px]" aria-hidden="true" />
            <span className="hidden sm:inline">Leave</span>
          </button>
        </div>
      </div>

      <ScreenShareDialog
        open={shareDialogOpen}
        pending={pending === "screen"}
        error={shareError}
        support={shareSupport}
        onClose={closeScreenShareDialog}
        onStart={(request) => void startScreenShare(request)}
      />
    </>
  );
}

function ScreenShareStatus({
  pending,
  onStop,
}: {
  pending: boolean;
  onStop: () => void;
}) {
  return (
    <div
      role="status"
      className="mb-2 inline-flex items-center gap-2 rounded-full border border-brass-400/30 bg-brass-400/10 px-2.5 py-1 text-[11px] font-medium text-brass-200 sm:gap-2.5 sm:px-3 sm:py-1.5"
    >
      <span
        className="relative inline-flex size-4 shrink-0 items-center justify-center"
        aria-hidden="true"
      >
        <span className="absolute inline-flex size-4 animate-pulse-soft rounded-full bg-brass-400/30" />
        <MonitorUp className="relative size-3" />
      </span>
      <span className="hidden sm:inline">You&apos;re sharing your screen</span>
      <span className="sm:hidden">Sharing screen</span>
      <button
        type="button"
        onClick={onStop}
        disabled={pending}
        className="inline-flex items-center gap-1 rounded-full border border-brass-400/30 px-2 py-0.5 text-[10px] font-semibold text-cream-50 transition-colors hover:bg-brass-400/20 disabled:opacity-60"
      >
        {pending ? (
          <Loader2 className="size-3 animate-spin" aria-hidden="true" />
        ) : (
          <ScreenShareOff className="size-3" aria-hidden="true" />
        )}
        Stop
      </button>
    </div>
  );
}

function ControlButton({
  label,
  icon: Icon,
  onClick,
  loading,
  pressed,
  tone = "default",
  disabled,
  badge = 0,
}: {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick: () => void;
  loading?: boolean;
  pressed?: boolean;
  tone?: "default" | "off" | "active" | "panel";
  disabled?: boolean;
  badge?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      className={cn(
        "relative inline-flex size-9 items-center justify-center rounded-xl transition-colors min-[360px]:size-10 sm:size-11",
        tone === "default" &&
          "bg-white/[0.05] text-cream-100 hover:bg-white/[0.12]",
        tone === "off" &&
          "bg-danger-500/15 text-danger-400 hover:bg-danger-500/25",
        tone === "active" &&
          "bg-brass-400 text-ink-950 hover:bg-brass-300",
        tone === "panel" &&
          "bg-cream-50 text-ink-950 hover:bg-cream-200",
        disabled && "pointer-events-none opacity-35",
      )}
    >
      {loading ? (
        <Loader2 className="size-[18px] animate-spin" aria-hidden="true" />
      ) : (
        <Icon className="size-[18px]" aria-hidden="true" />
      )}
      {badge > 0 ? (
        <span className="absolute -right-0.5 -top-0.5 inline-flex min-w-4 items-center justify-center rounded-full bg-brass-400 px-1 text-[10px] font-semibold leading-4 text-ink-950 ring-2 ring-ink-900">
          {badge > 9 ? "9+" : badge}
        </span>
      ) : null}
    </button>
  );
}

"use client";

import * as React from "react";
import { Copy, LockKeyhole, Timer, Users } from "lucide-react";
import { ConnectionState } from "livekit-client";
import { useConnectionState } from "@livekit/components-react";
import { LogoMark } from "@/components/brand/logo";
import { formatDuration } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";

export function MeetingHeader({
  title,
  roomName,
  participantCount,
  isLocked,
  onInvite,
}: {
  title: string;
  roomName: string;
  participantCount: number;
  isLocked: boolean;
  onInvite: () => void;
}) {
  const connectionState = useConnectionState();
  const [elapsedMs, setElapsedMs] = React.useState(0);
  const startedAt = React.useRef<number | null>(null);

  React.useEffect(() => {
    startedAt.current = Date.now();
    const interval = window.setInterval(() => {
      const started = startedAt.current;
      if (started !== null) setElapsedMs(Date.now() - started);
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  const status = connectionStatus(connectionState);

  return (
    <header className="relative z-20 flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-ink-950/50 px-3 pb-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] backdrop-blur sm:px-5 sm:pb-3 sm:pt-[max(0.75rem,env(safe-area-inset-top))]">
      <div className="flex min-w-0 items-center gap-3">
        <LogoMark className="size-8 rounded-[9px] sm:size-9 sm:rounded-[11px]" />
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="truncate text-[13px] font-semibold text-cream-50 sm:text-sm">
              {title}
            </h1>
            <span
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium",
                status.className,
              )}
            >
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  status.dotClassName,
                  status.pulse && "animate-pulse-soft",
                )}
              />
              {status.label}
            </span>
            {isLocked ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-brass-400/25 bg-brass-400/15 px-2 py-0.5 text-[10px] font-medium text-brass-200">
                <LockKeyhole className="size-2.5" aria-hidden="true" />
                Locked
              </span>
            ) : null}
          </div>

          <div className="mt-0.5 flex items-center gap-2 text-[11px] text-cream-400">
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Timer className="size-3" aria-hidden="true" />
              {formatDuration(elapsedMs, true)}
            </span>
            <span className="text-cream-600" aria-hidden="true">
              /
            </span>
            <span className="inline-flex items-center gap-1">
              <Users className="size-3" aria-hidden="true" />
              {participantCount}
              <span className="hidden sm:inline">
                {participantCount === 1 ? " person" : " people"}
              </span>
            </span>
            <span className="hidden max-w-[16rem] truncate font-mono text-[10px] text-cream-500 md:inline">
              {roomName}
            </span>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onInvite}
        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.05] px-3 text-[12px] font-medium text-cream-100 transition-colors hover:bg-white/[0.12]"
        aria-label="Invite people"
      >
        <Copy className="size-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">Invite</span>
      </button>
    </header>
  );
}

function connectionStatus(state: ConnectionState) {
  switch (state) {
    case ConnectionState.Connected:
      return {
        label: "Live",
        className: "border-sage-500/25 bg-sage-500/15 text-sage-300",
        dotClassName: "bg-sage-400",
        pulse: false,
      };
    case ConnectionState.Reconnecting:
    case ConnectionState.SignalReconnecting:
      return {
        label: "Reconnecting",
        className: "border-brass-400/25 bg-brass-400/15 text-brass-300",
        dotClassName: "bg-brass-400",
        pulse: true,
      };
    case ConnectionState.Connecting:
      return {
        label: "Connecting",
        className: "border-white/15 bg-white/[0.06] text-cream-300",
        dotClassName: "bg-cream-400",
        pulse: true,
      };
    default:
      return {
        label: "Offline",
        className: "border-danger-500/25 bg-danger-500/15 text-danger-400",
        dotClassName: "bg-danger-400",
        pulse: false,
      };
  }
}

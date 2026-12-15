"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock3,
  Hash,
  Loader2,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import type { WaitingRoomStatus } from "./types";

export function WaitingRoom({
  title,
  roomName,
  participantName,
  status,
  error,
  onRetry,
  onCancel,
}: {
  title: string;
  roomName: string;
  participantName: string;
  status: WaitingRoomStatus;
  error: string | null;
  onRetry: () => void;
  onCancel: () => void;
}) {
  const content = STATUS_CONTENT[status];
  const Icon = content.icon;
  const canRetry =
    status !== "pending" && status !== "admitted" && status !== "ended";

  return (
    <div className="meeting-surface flex min-h-dvh flex-col text-cream-50">
      <header className="flex items-center justify-between gap-4 px-4 pb-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6">
        <Link href="/" className="rounded-lg" aria-label="SkillSwaps Meet home">
          <Logo tone="light" />
        </Link>
        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-[11px] text-cream-300 sm:inline-flex">
            <Hash className="size-3 text-cream-500" aria-hidden="true" />
            <span className="max-w-[16rem] truncate font-mono">{roomName}</span>
          </span>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-3.5 py-2 text-xs font-medium text-cream-200 transition-colors hover:bg-white/10"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            Home
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-4 pb-[max(3rem,env(safe-area-inset-bottom))] pt-2 sm:px-6">
        <div className="rounded-[26px] border border-white/10 bg-ink-900/85 p-6 text-center shadow-lift backdrop-blur sm:p-9">
          <span
            className={cn(
              "mx-auto inline-flex size-14 items-center justify-center rounded-2xl ring-1 ring-inset",
              content.iconClassName,
            )}
          >
            <Icon
              className={cn(
                "size-6",
                status === "pending" || status === "admitted"
                  ? "animate-pulse-soft"
                  : "",
              )}
              aria-hidden="true"
            />
          </span>

          <p className="mt-5 text-[10px] font-semibold uppercase tracking-[0.18em] text-brass-400">
            {content.eyebrow}
          </p>
          <h1 className="mt-2 font-display text-[clamp(1.6rem,7vw,1.875rem)] font-semibold leading-tight tracking-[-0.025em] sm:text-4xl">
            {content.title}
          </h1>
          <p className="mx-auto mt-3 max-w-sm text-[13px] leading-relaxed text-cream-400">
            {content.body}
          </p>

          <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-left">
            <div className="flex items-center justify-between gap-4">
              <span className="shrink-0 text-[11px] uppercase tracking-[0.12em] text-cream-500">
                Meeting
              </span>
              <span className="min-w-0 max-w-[14rem] truncate text-[12px] font-medium text-cream-100">
                {title}
              </span>
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-4">
              <span className="shrink-0 text-[11px] uppercase tracking-[0.12em] text-cream-500">
                Joining as
              </span>
              <span className="inline-flex min-w-0 items-center gap-1.5 text-[12px] font-medium text-cream-100">
                <UserCheck className="size-3.5 shrink-0 text-sage-400" aria-hidden="true" />
                <span className="truncate">{participantName}</span>
              </span>
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-4">
              <span className="shrink-0 text-[11px] uppercase tracking-[0.12em] text-cream-500">
                State
              </span>
              <span
                role="status"
                aria-live="polite"
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium",
                  content.badgeClassName,
                )}
              >
                <span
                  className={cn("size-1.5 rounded-full", content.dotClassName)}
                />
                {content.stateLabel}
              </span>
            </div>
          </div>

          {error ? (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 rounded-xl border border-danger-500/30 bg-danger-500/10 px-3.5 py-3 text-left text-[12px] leading-relaxed text-danger-400"
            >
              <AlertTriangle
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <span>{error}</span>
            </div>
          ) : null}

          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-center">
            <Button variant="darkGhost" onClick={onCancel}>
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back to pre-join
            </Button>
            {canRetry ? (
              <Button variant="brand" onClick={onRetry}>
                <RefreshCw className="size-4" aria-hidden="true" />
                {status === "locked" ? "Check again" : "Try again"}
              </Button>
            ) : null}
            {status === "pending" ? (
              <span className="inline-flex items-center justify-center gap-2 text-[11px] text-cream-500">
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                Checking every few seconds
              </span>
            ) : null}
          </div>

          <p className="mt-6 flex items-start justify-center gap-1.5 border-t border-white/10 pt-5 text-[11px] leading-relaxed text-cream-500">
            <LockKeyhole className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            You stay on this device until the host admits you. No camera, mic or
            room media is connected while you wait.
          </p>
        </div>

        <p className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-cream-500">
          <ShieldCheck className="size-3.5 text-sage-400" aria-hidden="true" />
          Approval is verified by the server, not your browser.
        </p>
      </main>
    </div>
  );
}

type StatusContent = {
  icon: React.ComponentType<{ className?: string }>;
  eyebrow: string;
  title: string;
  body: string;
  stateLabel: string;
  iconClassName: string;
  badgeClassName: string;
  dotClassName: string;
};

const STATUS_CONTENT: Record<WaitingRoomStatus, StatusContent> = {
  pending: {
    icon: Clock3,
    eyebrow: "Waiting room",
    title: "The host has your request.",
    body: "You'll join automatically as soon as the host admits you. Keep this tab open — no audio or video is shared while you wait.",
    stateLabel: "Waiting",
    iconClassName: "bg-brass-400/10 text-brass-300 ring-brass-400/25",
    badgeClassName: "border-brass-400/25 bg-brass-400/10 text-brass-200",
    dotClassName: "bg-brass-400 animate-pulse-soft",
  },
  admitted: {
    icon: CheckCircle2,
    eyebrow: "Admitted",
    title: "You're in. Connecting…",
    body: "The host let you in. We're preparing your secure media connection now.",
    stateLabel: "Connecting",
    iconClassName: "bg-sage-500/15 text-sage-300 ring-sage-500/25",
    badgeClassName: "border-sage-500/25 bg-sage-500/15 text-sage-300",
    dotClassName: "bg-sage-400 animate-pulse-soft",
  },
  rejected: {
    icon: AlertTriangle,
    eyebrow: "Not admitted",
    title: "The host didn't let you in.",
    body: "The host declined this request. If you think you should be in this meeting, contact the host and ask them to admit you, then try again.",
    stateLabel: "Rejected",
    iconClassName: "bg-danger-500/10 text-danger-400 ring-danger-500/25",
    badgeClassName: "border-danger-500/25 bg-danger-500/15 text-danger-400",
    dotClassName: "bg-danger-400",
  },
  expired: {
    icon: Clock3,
    eyebrow: "Request expired",
    title: "Your request timed out.",
    body: "Waiting-room requests expire after a while to keep the room secure. You can send a fresh request to the host.",
    stateLabel: "Expired",
    iconClassName: "bg-white/[0.05] text-cream-400 ring-white/10",
    badgeClassName: "border-white/15 bg-white/[0.06] text-cream-300",
    dotClassName: "bg-cream-400",
  },
  locked: {
    icon: LockKeyhole,
    eyebrow: "Meeting locked",
    title: "The host locked this meeting.",
    body: "New participants can't join while the meeting is locked. We'll keep checking — if the host unlocks it and admits you, you'll connect automatically.",
    stateLabel: "Locked",
    iconClassName: "bg-brass-400/10 text-brass-300 ring-brass-400/25",
    badgeClassName: "border-brass-400/25 bg-brass-400/10 text-brass-200",
    dotClassName: "bg-brass-400",
  },
  ended: {
    icon: Clock3,
    eyebrow: "Meeting ended",
    title: "This meeting has ended.",
    body: "The host closed the room before admitting you. Ask the host for a fresh invite link if you still need to meet.",
    stateLabel: "Ended",
    iconClassName: "bg-white/[0.05] text-cream-400 ring-white/10",
    badgeClassName: "border-white/15 bg-white/[0.06] text-cream-300",
    dotClassName: "bg-cream-400",
  },
  error: {
    icon: AlertTriangle,
    eyebrow: "Connection problem",
    title: "We lost the waiting room.",
    body: "Your request is still safe. Check your connection and try again, or go back to the pre-join screen.",
    stateLabel: "Retrying",
    iconClassName: "bg-danger-500/10 text-danger-400 ring-danger-500/25",
    badgeClassName: "border-danger-500/25 bg-danger-500/15 text-danger-400",
    dotClassName: "bg-danger-400",
  },
};

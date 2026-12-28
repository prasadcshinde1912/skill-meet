"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CameraOff,
  Clock3,
  Hash,
  LockKeyhole,
  Mic,
  MicOff,
  RefreshCw,
  ShieldCheck,
  VideoOff,
} from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input } from "@/components/ui/input";
import { displayNameSchema } from "@/lib/validation/meeting";
import { getInitials } from "@/lib/utils/format";
import { cn } from "@/lib/utils/cn";
import {
  useCameraPreview,
  type CameraPreviewStatus,
} from "./use-camera-preview";

type PreJoinProps = {
  title: string;
  roomName: string;
  participantCount: number;
  name: string;
  onNameChange: (name: string) => void;
  cameraOn: boolean;
  micOn: boolean;
  onToggleCamera: () => void;
  onToggleMic: () => void;
  onJoin: () => void;
  joining: boolean;
  error: string | null;
  isHost: boolean;
  waitingRoomEnabled: boolean;
  isLocked: boolean;
};

export function PreJoin({
  title,
  roomName,
  participantCount,
  name,
  onNameChange,
  cameraOn,
  micOn,
  onToggleCamera,
  onToggleMic,
  onJoin,
  joining,
  error,
  isHost,
  waitingRoomEnabled,
  isLocked,
}: PreJoinProps) {
  const { videoRef, status, retry } = useCameraPreview(cameraOn);
  const [nameError, setNameError] = React.useState<string | null>(null);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (joining) return;

    const parsed = displayNameSchema.safeParse(name);
    if (!parsed.success) {
      setNameError(parsed.error.issues[0]?.message ?? "Enter your name.");
      return;
    }

    setNameError(null);
    onJoin();
  }

  return (
    <div className="meeting-surface flex min-h-dvh flex-col text-cream-50">
      <header className="flex items-center justify-between gap-4 px-4 pb-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6">
        <Link href="/" className="rounded-lg" aria-label="SkillMeet home">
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

      <main
        id="main-content"
        className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-2 sm:px-6 lg:pt-4"
      >
        <div className="grid items-center gap-4 sm:gap-7 [&>*]:min-w-0 lg:grid-cols-[1.12fr_0.88fr] lg:gap-12">
          <div>
            <div className="relative w-full aspect-video min-h-60 sm:min-h-72 overflow-hidden rounded-[26px] border border-white/10 bg-ink-850 shadow-lift">
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                aria-label="Camera preview"
                className={cn(
                  "relative h-full w-full -scale-x-100 object-cover transition-opacity duration-300",
                  status === "ready" ? "opacity-100" : "opacity-0",
                )}
              />

              {status !== "ready" ? (
                <PreviewPlaceholder status={status} onRetry={retry} />
              ) : null}

              <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between gap-3 bg-gradient-to-b from-ink-950/70 to-transparent p-4">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-ink-950/40 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-cream-200 backdrop-blur">
                  <Camera className="size-3" aria-hidden="true" />
                  Camera preview
                </span>
                <span className="rounded-full border border-white/15 bg-ink-950/40 px-2.5 py-1 text-[10px] font-medium text-cream-300 backdrop-blur">
                  {micOn ? "Mic will be on" : "Joining muted"}
                </span>
              </div>

              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink-950/85 via-ink-950/30 to-transparent p-4 pt-14">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-cream-50/10 text-[11px] font-semibold text-cream-100 ring-1 ring-inset ring-white/15">
                      {name.trim() ? getInitials(name) : "You"}
                    </span>
                    <span className="flex min-w-0 items-baseline gap-1.5 text-sm font-medium text-cream-50">
                      <span className="truncate">
                        {name.trim() || "Your name"}
                      </span>
                      <span className="shrink-0 text-xs font-normal text-cream-400">
                        (You)
                      </span>
                    </span>
                  </div>
                  <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-ink-950/50 text-cream-200 ring-1 ring-inset ring-white/10">
                    {micOn ? (
                      <Mic className="size-3.5" aria-hidden="true" />
                    ) : (
                      <MicOff
                        className="size-3.5 text-danger-400"
                        aria-hidden="true"
                      />
                    )}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-col gap-2 text-[11px] text-cream-500 sm:flex-row sm:items-center sm:justify-between">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck
                  className="size-3.5 text-sage-400"
                  aria-hidden="true"
                />
                Preview stays on this device until you join.
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-sage-400" />
                {participantCount > 0
                  ? `${participantCount} ${participantCount === 1 ? "person" : "people"} already in the room`
                  : "You're the first one here"}
              </span>
            </div>
          </div>

          <div className="rounded-3xl border border-white/10 bg-ink-900 p-5 sm:p-8">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-brass-400">
              {isHost ? "Hosting" : "Joining"}
            </p>
            <h1 className="mt-2 font-display text-[clamp(1.6rem,7vw,1.875rem)] font-semibold leading-tight tracking-[-0.025em] sm:text-4xl">
              {title}
            </h1>
            <p className="mt-2 hidden text-[13px] text-cream-400 sm:block">
              Choose how you’ll appear in the room.
            </p>

            <form
              onSubmit={handleSubmit}
              className="mt-4 space-y-4 sm:mt-6 sm:space-y-5"
              noValidate
            >
              <div>
                <FieldLabel htmlFor="prejoin-name" tone="dark">
                  Display name
                </FieldLabel>
                <Input
                  id="prejoin-name"
                  tone="dark"
                  value={name}
                  onChange={(event) => {
                    onNameChange(event.target.value);
                    setNameError(null);
                  }}
                  placeholder="e.g. Amara Okafor"
                  autoComplete="name"
                  maxLength={40}
                  disabled={joining}
                  aria-invalid={Boolean(nameError)}
                  aria-describedby={
                    nameError ? "prejoin-name-error" : undefined
                  }
                />
                {nameError ? (
                  <p
                    id="prejoin-name-error"
                    className="mt-1.5 text-xs font-medium text-danger-400"
                  >
                    {nameError}
                  </p>
                ) : null}
              </div>

              <div className="grid gap-2 min-[360px]:grid-cols-2 lg:grid-cols-1">
                <DeviceSwitch
                  icon={cameraOn ? Camera : CameraOff}
                  label="Camera"
                  description={
                    cameraOn ? "Start with video on" : "Join with camera off"
                  }
                  enabled={cameraOn}
                  onToggle={onToggleCamera}
                  disabled={joining}
                />
                <DeviceSwitch
                  icon={micOn ? Mic : MicOff}
                  label="Microphone"
                  description={micOn ? "Start with mic on" : "Join muted"}
                  enabled={micOn}
                  onToggle={onToggleMic}
                  disabled={joining}
                />
              </div>

              {isLocked && !isHost ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-brass-400/30 bg-brass-400/10 px-3.5 py-3 text-[13px] leading-relaxed text-brass-200"
                >
                  <LockKeyhole
                    className="mt-0.5 size-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    The host locked this meeting. New participants can&apos;t
                    join until it is unlocked.
                  </span>
                </div>
              ) : null}

              {waitingRoomEnabled && !isHost && !isLocked ? (
                <div className="flex items-start gap-2.5 rounded-xl border border-brass-400/20 bg-brass-400/[0.07] px-3.5 py-3 text-[12px] leading-relaxed text-brass-200">
                  <Clock3
                    className="mt-0.5 size-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    The host must approve your request before you connect.
                  </span>
                </div>
              ) : null}

              {error ? (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-danger-500/30 bg-danger-500/10 px-3.5 py-3 text-[13px] leading-relaxed text-danger-400"
                >
                  <AlertTriangle
                    className="mt-0.5 size-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{error}</span>
                </div>
              ) : null}

              <Button
                type="submit"
                variant="brand"
                size="lg"
                className="w-full"
                loading={joining}
                disabled={joining}
              >
                {joining
                  ? waitingRoomEnabled && !isHost
                    ? "Sending request to host"
                    : "Joining meeting"
                  : waitingRoomEnabled && !isHost
                    ? "Ask to join"
                    : "Join meeting"}
                {!joining ? (
                  <ArrowRight className="size-4" aria-hidden="true" />
                ) : null}
              </Button>

              <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-cream-500">
                <LockKeyhole
                  className="mt-0.5 size-3.5 shrink-0"
                  aria-hidden="true"
                />
                Your browser may ask for microphone access when you join with
                audio.
              </p>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}

const previewMessages: Record<
  Exclude<CameraPreviewStatus, "ready">,
  { title: string; body: string; retry: boolean }
> = {
  off: {
    title: "Camera is off",
    body: "Turn on video to check your framing.",
    retry: false,
  },
  requesting: {
    title: "Starting camera",
    body: "Allow camera access in your browser if prompted.",
    retry: false,
  },
  denied: {
    title: "Camera access is blocked",
    body: "Allow access in your browser settings, or join with video off.",
    retry: true,
  },
  unavailable: {
    title: "No camera found",
    body: "Connect a camera or continue with video off.",
    retry: true,
  },
  insecure: {
    title: "Camera needs a secure connection",
    body: "Camera preview requires HTTPS or localhost. Open the app over a secure origin to use video.",
    retry: false,
  },
  error: {
    title: "Camera couldn't start",
    body: "Another app may be using the camera. Close it, then try again — or join with audio only.",
    retry: true,
  },
};

function PreviewPlaceholder({
  status,
  onRetry,
}: {
  status: Exclude<CameraPreviewStatus, "ready">;
  onRetry: () => void;
}) {
  if (status === "requesting") {
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
        <span className="inline-flex size-11 items-center justify-center rounded-full border border-white/10 bg-white/[0.05]">
          <RefreshCw
            className="size-5 animate-spin text-brass-400"
            aria-hidden="true"
          />
        </span>
        <p className="text-xs text-cream-400">Waiting for camera…</p>
      </div>
    );
  }

  const message = previewMessages[status];

  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
      <span className="hidden size-10 items-center sm:inline-flex justify-center rounded-2xl bg-white/[0.05] text-cream-400 ring-1 ring-inset ring-white/10">
        <VideoOff className="size-5" aria-hidden="true" />
      </span>
      <p role="status" className="mt-2 text-sm font-semibold text-cream-100">
        {message.title}
      </p>
      <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-cream-400">
        {message.body}
      </p>
      {message.retry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 px-3 text-[11px] font-medium text-cream-100 transition-colors hover:bg-white/10"
        >
          <RefreshCw className="size-3" aria-hidden="true" />
          Try again
        </button>
      ) : null}
    </div>
  );
}

function DeviceSwitch({
  icon: Icon,
  label,
  description,
  enabled,
  onToggle,
  disabled,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  description: string;
  enabled: boolean;
  onToggle: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      aria-label={`${label}: ${enabled ? "on" : "off"}`}
      onClick={onToggle}
      disabled={disabled}
      className="flex w-full items-center justify-between gap-1 rounded-xl border border-white/10 bg-white/[0.03] px-2 py-3 sm:gap-3 sm:px-3.5 text-left transition-colors hover:bg-white/[0.06] disabled:opacity-60"
    >
      <span className="flex min-w-0 items-center gap-3">
        <span className="hidden size-9 shrink-0 items-center sm:inline-flex justify-center rounded-lg bg-white/[0.06] text-cream-200 ring-1 ring-inset ring-white/10">
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block text-[13px] font-medium text-cream-100">
            {label}
          </span>
          <span className="hidden text-[11px] text-cream-500 sm:block">
            {description}
          </span>
        </span>
      </span>
      <span
        className={cn(
          "relative h-6 w-10 shrink-0 rounded-full transition-colors",
          enabled ? "bg-brass-500" : "bg-white/15",
        )}
        aria-hidden="true"
      >
        <span
          className={cn(
            "absolute top-0.5 size-5 rounded-full bg-cream-50 shadow-sm transition-transform",
            enabled ? "translate-x-[18px]" : "translate-x-0.5",
          )}
        />
      </span>
    </button>
  );
}

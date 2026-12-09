"use client";

import * as React from "react";
import {
  AlertTriangle,
  AppWindow,
  AudioLines,
  Check,
  Loader2,
  Monitor,
  MonitorUp,
  PanelsTopLeft,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils/cn";
import type {
  ScreenShareSupport,
  ScreenShareSurface,
} from "./screen-share-options";

export type ScreenShareRequest = {
  surface: ScreenShareSurface;
  includeAudio: boolean;
};

type SurfaceOption = {
  value: ScreenShareSurface;
  label: string;
  shortLabel: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
};

function surfaceOptions(chromium: boolean): SurfaceOption[] {
  return [
    {
      value: "monitor",
      label: "Entire screen",
      shortLabel: "entire screen",
      description: "Share everything on one display. Best for demos and slides.",
      icon: Monitor,
    },
    {
      value: "window",
      label: "A window",
      shortLabel: "a window",
      description: "Share a single app window and keep the rest private.",
      icon: AppWindow,
    },
    {
      value: "browser",
      label: "Browser tab",
      shortLabel: "a browser tab",
      description: chromium
        ? "Share one tab with optional tab audio. Best for documents and slides."
        : "May appear as a tab or window, depending on your browser.",
      icon: PanelsTopLeft,
    },
  ];
}

export function ScreenShareDialog({
  open,
  pending,
  error,
  support,
  onClose,
  onStart,
}: {
  open: boolean;
  pending: boolean;
  error: string | null;
  support: ScreenShareSupport;
  onClose: () => void;
  onStart: (request: ScreenShareRequest) => void;
}) {
  const [surface, setSurface] = React.useState<ScreenShareSurface>("monitor");
  const [includeAudio, setIncludeAudio] = React.useState(false);
  // Guards against a click + keyboard/implicit form submission firing the
  // start request twice before the parent's pending state has rendered.
  const submitLockRef = React.useRef(false);

  React.useEffect(() => {
    // A failed/cancelled attempt leaves the dialog open without pending, and a
    // successful/early-returned attempt closes it. Either way, allow a later
    // intentional request to submit again.
    if (!pending || !open) submitLockRef.current = false;
  }, [open, pending]);

  const options = surfaceOptions(support.chromium);
  const selected = options.find((option) => option.value === surface) ?? options[0]!;

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || submitLockRef.current) return;
    submitLockRef.current = true;
    onStart({ surface, includeAudio });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Share your screen"
      description="Pick what you'd like to share, then choose the exact source in your browser's picker."
      className="max-h-[calc(100dvh-1rem)] max-w-lg overflow-y-auto scrollbar-slim sm:max-h-[calc(100dvh-3rem)]"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div
          role="group"
          aria-label="What would you like to share?"
          className="grid gap-2 sm:grid-cols-3"
        >
          {options.map((option) => {
            const Icon = option.icon;
            const isSelected = option.value === surface;

            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={isSelected}
                disabled={pending}
                onClick={() => setSurface(option.value)}
                className={cn(
                  "relative flex w-full items-start gap-3 rounded-2xl border p-3 text-left transition-colors disabled:opacity-60 sm:flex-col sm:gap-2.5",
                  isSelected
                    ? "border-brass-400/60 bg-brass-400/[0.12]"
                    : "border-white/10 bg-white/[0.03] hover:border-white/20 hover:bg-white/[0.06]",
                )}
              >
                <span
                  className={cn(
                    "inline-flex size-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset",
                    isSelected
                      ? "bg-brass-400/15 text-brass-300 ring-brass-400/30"
                      : "bg-white/[0.05] text-cream-300 ring-white/10",
                  )}
                >
                  <Icon className="size-4" aria-hidden="true" />
                </span>

                <span className="min-w-0 flex-1 pr-5 sm:flex-none sm:pr-0">
                  <span className="block text-[13px] font-medium text-cream-100">
                    {option.label}
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-relaxed text-cream-500">
                    {option.description}
                  </span>
                </span>

                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute right-3 top-3 inline-flex size-4 items-center justify-center rounded-full border transition-colors",
                    isSelected
                      ? "border-brass-400 bg-brass-400 text-ink-950"
                      : "border-white/20 bg-transparent text-transparent",
                  )}
                >
                  <Check className="size-2.5" strokeWidth={3} />
                </span>
              </button>
            );
          })}
        </div>

        {support.systemAudio ? (
          <button
            type="button"
            role="switch"
            aria-checked={includeAudio}
            aria-label="Include tab or system audio"
            disabled={pending}
            onClick={() => setIncludeAudio((value) => !value)}
            className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-3 text-left transition-colors hover:bg-white/[0.06] disabled:opacity-60"
          >
            <span className="flex min-w-0 items-center gap-3">
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/[0.06] text-cream-200 ring-1 ring-inset ring-white/10">
                <AudioLines className="size-4" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] font-medium text-cream-100">
                  Share audio
                </span>
                <span className="block text-[11px] leading-relaxed text-cream-500">
                  Include tab or system audio when your browser and OS allow it.
                </span>
              </span>
            </span>
            <span
              aria-hidden="true"
              className={cn(
                "relative h-6 w-10 shrink-0 rounded-full transition-colors",
                includeAudio ? "bg-sage-500" : "bg-white/15",
              )}
            >
              <span
                className={cn(
                  "absolute top-0.5 size-5 rounded-full bg-cream-50 shadow-sm transition-transform",
                  includeAudio ? "translate-x-[18px]" : "translate-x-0.5",
                )}
              />
            </span>
          </button>
        ) : null}

        <div className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-3 text-[11px] leading-relaxed text-cream-400">
          <ShieldCheck
            className="mt-0.5 size-3.5 shrink-0 text-sage-400"
            aria-hidden="true"
          />
          <p>
            Your browser controls the final picker. We pass your choice as a
            preference, but some browsers and Linux desktop portals still show
            their own screen, window, workspace or region options.
          </p>
        </div>

        {pending ? (
          <div
            role="status"
            className="flex items-start gap-2 rounded-xl border border-brass-400/25 bg-brass-400/[0.08] px-3.5 py-3 text-[12px] leading-relaxed text-brass-200"
          >
            <Loader2
              className="mt-0.5 size-3.5 shrink-0 animate-spin"
              aria-hidden="true"
            />
            <span>
              Choose the exact screen, window or tab in your browser. This dialog
              closes once sharing starts.
            </span>
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-danger-500/30 bg-danger-500/10 px-3.5 py-3 text-[12px] leading-relaxed text-danger-400"
          >
            <AlertTriangle
              className="mt-0.5 size-4 shrink-0"
              aria-hidden="true"
            />
            <span>{error}</span>
          </div>
        ) : null}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="darkGhost" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" variant="brand" loading={pending}>
            {!pending ? <MonitorUp className="size-4" aria-hidden="true" /> : null}
            {pending ? "Waiting for browser…" : `Share ${selected.shortLabel}`}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

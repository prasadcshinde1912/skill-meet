"use client";

import { AlertTriangle, Loader2 } from "lucide-react";
import { LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export function ConnectingScreen({
  title,
  error,
  onExit,
}: {
  title?: string;
  error?: string | null;
  onExit?: () => void;
}) {
  return (
    <div className="meeting-surface flex min-h-dvh flex-col items-center justify-center px-5 text-cream-50">
      <div className="relative flex items-center justify-center">
        <span className="absolute size-28 animate-pulse-soft rounded-full bg-brass-400/10" />
        <span className="absolute size-20 rounded-full bg-cream-50/[0.04]" />
        <LogoMark className="relative size-12 rounded-2xl" />
      </div>

      {error ? (
        <div role="alert" className="mt-8 w-full max-w-md rounded-2xl border border-danger-500/25 bg-danger-500/[0.08] p-5 text-center">
          <AlertTriangle
            className="mx-auto size-5 text-danger-400"
            aria-hidden="true"
          />
          <h1 className="mt-2 font-display text-xl font-semibold">
            Couldn&apos;t connect
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-cream-300">
            {error}
          </p>
          {onExit ? (
            <Button
              variant="darkGhost"
              size="sm"
              className="mt-4"
              onClick={onExit}
            >
              Back to pre-join
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="mt-8 text-center" role="status" aria-live="polite">
          <h1 className="font-display text-2xl font-semibold tracking-[-0.02em]">
            {title ? `Joining ${title}` : "Preparing your meeting"}
          </h1>
          <p className="mt-2 inline-flex items-center gap-2 text-sm text-cream-400">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            {title ? "Connecting audio and video…" : "Checking room access…"}
          </p>
        </div>
      )}
    </div>
  );
}

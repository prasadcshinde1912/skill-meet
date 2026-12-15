"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-cream-50 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(1.25rem,env(safe-area-inset-top))] text-center">
      <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-danger-500/10 text-danger-600">
        <AlertTriangle className="size-5" aria-hidden="true" />
      </span>
      <h1 className="mt-5 font-display text-3xl font-semibold tracking-[-0.02em] text-ink-950">
        Something went wrong.
      </h1>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-500">
        The meeting hit an unexpected error. Your meeting credentials are never
        stored in the browser beyond the active session.
      </p>
      <Button className="mt-6" onClick={reset}>
        <RotateCcw className="size-4" aria-hidden="true" />
        Try again
      </Button>
    </div>
  );
}

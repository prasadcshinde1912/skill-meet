import Link from "next/link";
import { ArrowLeft, DoorOpen, RotateCcw } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export function MeetingEnded({
  title,
  reason,
  onRejoin,
}: {
  title: string;
  reason: string | null;
  onRejoin: () => void;
}) {
  return (
    <div className="meeting-surface flex min-h-dvh flex-col text-cream-50">
      <header className="flex items-center justify-between px-4 pb-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6">
        <Link href="/" className="rounded-lg" aria-label="SkillSwaps Meet home">
          <Logo tone="light" />
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-5 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-10">
        <div className="rounded-3xl border border-white/10 bg-ink-900/80 p-6 text-center shadow-lift sm:p-10">
          <span className="mx-auto inline-flex size-14 items-center justify-center rounded-2xl bg-white/[0.06] text-cream-200 ring-1 ring-inset ring-white/10">
            <DoorOpen className="size-6" aria-hidden="true" />
          </span>
          <h1 className="mt-5 font-display text-3xl font-semibold tracking-[-0.025em]">
            You left the meeting
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-cream-300">
            <span className="font-medium text-cream-100">{title}</span>
            {reason ? ` · ${reason}` : null}
          </p>

          <div className="mt-7 flex flex-col items-center justify-center gap-2.5 sm:flex-row">
            <Button variant="brand" size="lg" onClick={onRejoin}>
              <RotateCcw className="size-4" aria-hidden="true" />
              Rejoin meeting
            </Button>
            <Link
              href="/"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-white/15 px-6 text-sm font-medium text-cream-100 transition-colors hover:bg-white/10"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back home
            </Link>
          </div>

          <p className="mt-6 text-[11px] text-cream-500">
            Chat history is not saved after a room ends.
          </p>
        </div>
      </main>
    </div>
  );
}

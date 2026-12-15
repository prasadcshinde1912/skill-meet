import Link from "next/link";
import { Compass } from "lucide-react";
import { Logo } from "@/components/brand/logo";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col bg-cream-50">
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between px-5 pb-5 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-8">
        <Link href="/" aria-label="SkillSwaps Meet home">
          <Logo />
        </Link>
      </header>
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-5 pb-[max(5rem,env(safe-area-inset-bottom))]">
        <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-ink-950 text-cream-50">
          <Compass className="size-5" aria-hidden="true" />
        </span>
        <h1 className="mt-5 font-display text-4xl font-semibold tracking-[-0.03em] text-ink-950">
          That page isn&apos;t here.
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-ink-500">
          Check the invite link, or head back to the meeting lobby to create or
          join a room.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex h-11 w-fit items-center rounded-full bg-ink-950 px-5 text-sm font-medium text-cream-50 transition-colors hover:bg-ink-800"
        >
          Back to SkillSwaps Meet
        </Link>
      </main>
    </div>
  );
}

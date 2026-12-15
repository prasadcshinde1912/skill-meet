import Link from "next/link";
import { ArrowLeft, Clock3, LockKeyhole, LogIn } from "lucide-react";
import { Logo } from "@/components/brand/logo";

type MeetingStateKind =
  | "not-found"
  | "not-configured"
  | "error"
  | "sign-in-required"
  | "not-authorized"
  | "locked";

export function MeetingState({
  kind,
  roomName,
  missingEnv = [],
}: {
  kind: MeetingStateKind;
  roomName?: string;
  missingEnv?: string[];
}) {
  const content = {
    "not-found": {
      eyebrow: "Meeting unavailable",
      title: "We couldn't find that meeting.",
      body: "The meeting may have ended, or the invite link may be incomplete. Ask the host for a fresh link.",
    },
    "not-configured": {
      eyebrow: "Setup required",
      title: "LiveKit isn't connected yet.",
      body: "This SkillSwaps Meet instance is running without LiveKit credentials, so live meetings are disabled on purpose.",
    },
    error: {
      eyebrow: "Connection problem",
      title: "The meeting service is unreachable.",
      body: "We couldn't reach LiveKit to load this room. Check the server configuration or try again in a moment.",
    },
    "sign-in-required": {
      eyebrow: "Account required",
      title: "Sign in to join this meeting.",
      body: "The host limited this meeting to signed-in accounts. Sign in or create a free account to continue. Guests can still join open meetings.",
    },
    "not-authorized": {
      eyebrow: "Access denied",
      title: "You can't join this meeting.",
      body: "Your account doesn't have access to this room. If you think this is a mistake, ask the host for a new invite.",
    },
    locked: {
      eyebrow: "Meeting locked",
      title: "This meeting is locked.",
      body: "The host locked the meeting to new participants. Anyone already connected stays in the room. Ask the host to unlock it if you still need to join.",
    },
  }[kind];

  const signInHref = roomName
    ? `/login?next=${encodeURIComponent(`/meeting/${roomName}`)}`
    : "/login";
  const signUpHref = roomName
    ? `/signup?next=${encodeURIComponent(`/meeting/${roomName}`)}`
    : "/signup";

  return (
    <div className="meeting-surface flex min-h-dvh flex-col text-cream-50">
      <header className="flex items-center justify-between px-4 pb-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6">
        <Link href="/" className="rounded-lg" aria-label="SkillSwaps Meet home">
          <Logo tone="light" />
        </Link>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-3.5 py-2 text-xs font-medium text-cream-200 transition-colors hover:bg-white/10"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back home
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-5 pb-[max(3rem,env(safe-area-inset-bottom))] pt-12">
        <div className="rounded-3xl border border-white/10 bg-ink-900/80 p-6 shadow-lift sm:p-9">
          <span className="inline-flex items-center gap-2 rounded-full border border-brass-400/25 bg-brass-400/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-brass-300">
            {content.eyebrow}
          </span>

          <h1 className="mt-5 font-display text-3xl font-semibold leading-tight tracking-[-0.02em] sm:text-4xl">
            {content.title}
          </h1>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-cream-300">
            {content.body}
          </p>

          {roomName ? (
            <p className="mt-5 inline-flex max-w-full items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 font-mono text-xs text-cream-300">
              <LockKeyhole className="size-3.5 shrink-0 text-cream-500" aria-hidden="true" />
              <span className="min-w-0 truncate">{roomName}</span>
            </p>
          ) : null}

          {kind === "not-configured" ? (
            <div className="mt-6 space-y-3">
              {missingEnv.length > 0 ? (
                <p className="text-xs text-cream-400">
                  Missing environment variables:{" "}
                  <span className="font-mono text-cream-200">
                    {missingEnv.join(", ")}
                  </span>
                </p>
              ) : null}
              <pre className="overflow-x-auto rounded-xl border border-white/10 bg-ink-950 p-4 text-[12px] leading-6 text-cream-200">
                <code>
                  cp .env.example .env.local{"\n"}
                  # add your LiveKit URL, API key and secret{"\n"}
                  npm run dev
                </code>
              </pre>
              <p className="text-xs leading-relaxed text-cream-500">
                See the README for the full setup guide. API secrets stay on the
                server and are never sent to the browser.
              </p>
            </div>
          ) : null}

          <div className="mt-7 flex flex-wrap items-center gap-3">
            {kind === "sign-in-required" ? (
              <>
                <Link
                  href={signInHref}
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-cream-50 px-5 text-sm font-semibold text-ink-950 transition-colors hover:bg-cream-200"
                >
                  <LogIn className="size-4" aria-hidden="true" />
                  Sign in
                </Link>
                <Link
                  href={signUpHref}
                  className="inline-flex h-11 items-center gap-2 rounded-full border border-white/15 px-5 text-sm font-medium text-cream-100 transition-colors hover:bg-white/10"
                >
                  Create an account
                </Link>
              </>
            ) : (
              <Link
                href="/"
                className="inline-flex h-11 items-center gap-2 rounded-full bg-cream-50 px-5 text-sm font-semibold text-ink-950 transition-colors hover:bg-cream-200"
              >
                <ArrowLeft className="size-4" aria-hidden="true" />
                Return home
              </Link>
            )}

            {kind === "not-configured" ? (
              <Link
                href="/#setup"
                className="inline-flex h-11 items-center gap-2 rounded-full border border-white/15 px-5 text-sm font-medium text-cream-100 transition-colors hover:bg-white/10"
              >
                Setup guide
              </Link>
            ) : null}
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/10 pt-5 text-[11px] text-cream-500">
            <span className="inline-flex items-center gap-1.5">
              <Clock3 className="size-3.5" aria-hidden="true" />
              Rooms close after 15 minutes empty
            </span>
            <span className="inline-flex items-center gap-1.5">
              <LockKeyhole className="size-3.5" aria-hidden="true" />
              Tokens are scoped to one room
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}

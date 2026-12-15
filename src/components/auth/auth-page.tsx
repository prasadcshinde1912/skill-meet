import type { ReactNode } from "react";
import { Check, ShieldCheck, Video } from "lucide-react";

const POINTS = [
  "Create and join meetings from the browser",
  "Keep your own meeting history in one place",
  "Verify every session on the server",
];

export function AuthPage({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-7xl px-5 pb-16 pt-6 sm:px-8 lg:pb-24 lg:pt-10">
      <div className="grid items-center gap-10 lg:grid-cols-[0.88fr_1.12fr] lg:gap-16">
        <aside className="max-w-lg animate-fade-up">
          <span className="inline-flex items-center gap-2 rounded-full border border-ink-950/10 bg-white/45 px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-600 backdrop-blur">
            <ShieldCheck className="size-3.5 text-brass-600" aria-hidden="true" />
            Your account
          </span>

          <h1 className="mt-6 font-display text-[clamp(2rem,9vw,2.7rem)] font-semibold leading-[1.03] tracking-[-0.035em] text-ink-950 sm:text-5xl">
            One account for every{" "}
            <em className="font-medium italic text-brass-600">conversation</em>.
          </h1>

          <p className="mt-5 text-[15px] leading-[1.75] text-ink-600">
            Sign in to create meetings, keep your own meeting history and manage
            your account details. Guests can still join open meetings without an
            account.
          </p>

          <ul className="mt-7 grid gap-2.5 text-[13px] text-ink-700">
            {POINTS.map((point) => (
              <li key={point} className="flex items-center gap-2">
                <span className="inline-flex size-4 items-center justify-center rounded-full bg-sage-200 text-ink-700">
                  <Check className="size-2.5" strokeWidth={3} aria-hidden="true" />
                </span>
                {point}
              </li>
            ))}
          </ul>

          <div className="mt-8 flex items-center gap-2 border-t border-ink-950/10 pt-5 text-xs text-ink-500">
            <Video className="size-4 text-brass-600" aria-hidden="true" />
            Video, screen sharing and chat stay in one focused room.
          </div>
        </aside>

        <div className="animate-fade-up [animation-delay:120ms]">{children}</div>
      </div>
    </div>
  );
}

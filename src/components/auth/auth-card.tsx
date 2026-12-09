import type { ReactNode } from "react";
import { LockKeyhole } from "lucide-react";

export function AuthCard({
  eyebrow,
  title,
  description,
  children,
  footer,
}: {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="relative">
      <div
        aria-hidden="true"
        className="absolute -inset-3 -z-10 rounded-[32px] bg-gradient-to-br from-brass-300/30 via-transparent to-sage-300/30 blur-xl"
      />

      <div className="relative overflow-hidden rounded-[26px] border border-ink-950/10 bg-cream-50/95 shadow-lift backdrop-blur">
        <div className="flex items-center justify-between gap-4 border-b border-ink-950/10 px-5 py-4 sm:px-6">
          <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-500">
            {eyebrow}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-ink-950/10 bg-white/50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-500">
            <LockKeyhole className="size-3" aria-hidden="true" />
            Server verified
          </span>
        </div>

        <div className="px-5 pb-6 pt-6 sm:px-6">
          <h2 className="font-display text-3xl font-semibold leading-tight tracking-[-0.025em] text-ink-950">
            {title}
          </h2>
          <p className="mt-2 text-[13px] leading-relaxed text-ink-500">
            {description}
          </p>

          <div className="mt-6">{children}</div>
        </div>

        {footer ? (
          <div className="border-t border-ink-950/10 bg-cream-100/60 px-5 py-4 text-center text-[13px] text-ink-500 sm:px-6">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}

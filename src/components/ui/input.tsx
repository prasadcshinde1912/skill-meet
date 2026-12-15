import * as React from "react";
import { cn } from "@/lib/utils/cn";

type Tone = "light" | "dark";

export type InputProps = React.ComponentPropsWithoutRef<"input"> & {
  tone?: Tone;
};

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  function Input({ className, tone = "light", ...props }, ref) {
    return (
      <input
        ref={ref}
        className={cn(
          "h-11 w-full rounded-xl border px-3.5 text-base transition-colors duration-150 outline-none sm:text-sm",
          "disabled:cursor-not-allowed disabled:opacity-60",
          tone === "light"
            ? "border-ink-950/15 bg-white/70 text-ink-950 placeholder:text-ink-400 focus:border-ink-950/40 focus:bg-white"
            : "border-white/10 bg-white/[0.05] text-cream-50 placeholder:text-cream-500 focus:border-brass-400/60 focus:bg-white/[0.08]",
          className,
        )}
        {...props}
      />
    );
  },
);

export function FieldLabel({
  className,
  tone = "light",
  children,
  ...props
}: React.ComponentPropsWithoutRef<"label"> & { tone?: Tone }) {
  return (
    <label
      className={cn(
        "mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em]",
        tone === "light" ? "text-ink-500" : "text-cream-400",
        className,
      )}
      {...props}
    >
      {children}
    </label>
  );
}

export function FieldHint({
  className,
  tone = "light",
  children,
}: {
  className?: string;
  tone?: Tone;
  children: React.ReactNode;
}) {
  return (
    <p
      className={cn(
        "mt-1.5 text-xs leading-relaxed",
        tone === "light" ? "text-ink-500" : "text-cream-400",
        className,
      )}
    >
      {children}
    </p>
  );
}

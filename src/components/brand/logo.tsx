import { ArrowLeftRight } from "lucide-react";
import { cn } from "@/lib/utils/cn";

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex size-9 shrink-0 items-center justify-center rounded-[11px] bg-accent text-white",
        className,
      )}
      aria-hidden
    >
      <ArrowLeftRight className="size-[64%]" strokeWidth={2.5} />
    </span>
  );
}

export function Logo({
  tone,
  className,
  markClassName,
}: {
  tone?: "dark" | "light";
  className?: string;
  markClassName?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 whitespace-nowrap text-[17px] font-bold tracking-[-.055em] sm:text-[21px]",
        tone === "light" ? "text-white" : "text-ink-950",
        className,
      )}
    >
      <LogoMark className={markClassName} />
      <span>
        Skill<span className="font-normal">Meet</span>
      </span>
    </span>
  );
}

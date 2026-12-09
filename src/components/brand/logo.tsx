import Image from "next/image";
import { cn } from "@/lib/utils/cn";

const LOGO_SRC = "/skillswaps-meet-logo.png";
const LOGO_WIDTH = 291;
const LOGO_HEIGHT = 168;

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "relative inline-flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-[11px] bg-white ring-1 ring-inset ring-black/5",
        className,
      )}
      aria-hidden="true"
    >
      <Image
        src={LOGO_SRC}
        alt=""
        width={LOGO_WIDTH}
        height={LOGO_HEIGHT}
        sizes="48px"
        className="h-full w-full object-contain"
      />
    </span>
  );
}

type LogoProps = {
  tone?: "dark" | "light";
  className?: string;
  markClassName?: string;
};

export function Logo({ tone = "dark", className, markClassName }: LogoProps) {
  const isLight = tone === "light";

  return (
    <span className={cn("inline-flex items-center", className)}>
      <span
        className={cn(
          "relative inline-flex h-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white ring-1 ring-inset",
          isLight ? "ring-white/20" : "ring-black/5",
          markClassName,
        )}
      >
        <Image
          src={LOGO_SRC}
          alt="SkillSwaps Meet"
          width={LOGO_WIDTH}
          height={LOGO_HEIGHT}
          sizes="96px"
          className="h-full w-auto object-contain"
        />
      </span>
    </span>
  );
}

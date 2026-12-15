import Image from "next/image";
import { cn } from "@/lib/utils/cn";

/*
 * The original brand file is an RGB PNG with a baked-in white background.
 * `skillswaps-meet-logo-transparent.png` is the same artwork with the white
 * matte converted to alpha — the mark itself is untouched. Keep the original
 * file in `public/` as the source of truth.
 */
const LOGO_SRC = "/skillswaps-meet-logo-transparent.png";
const LOGO_WIDTH = 262;
const LOGO_HEIGHT = 139;

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "relative inline-flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-[11px] bg-cream-50 ring-1 ring-inset ring-black/5",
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
        loading="eager"
        className="h-auto w-[92%] object-contain"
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
      {isLight ? (
        <span
          className={cn(
            "relative inline-flex h-12 shrink-0 items-center justify-center rounded-xl bg-cream-50 px-2.5 ring-1 ring-inset ring-white/20",
            markClassName,
          )}
        >
          <Image
            src={LOGO_SRC}
            alt="SkillSwaps Meet"
            width={LOGO_WIDTH}
            height={LOGO_HEIGHT}
            sizes="96px"
            loading="eager"
            className="h-8 w-auto object-contain"
          />
        </span>
      ) : (
        <Image
          src={LOGO_SRC}
          alt="SkillSwaps Meet"
          width={LOGO_WIDTH}
          height={LOGO_HEIGHT}
          sizes="96px"
          loading="eager"
          className={cn("h-8 w-auto object-contain sm:h-9", markClassName)}
        />
      )}
    </span>
  );
}

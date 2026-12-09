import * as React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils/cn";

export type ButtonVariant =
  | "primary"
  | "brand"
  | "secondary"
  | "outline"
  | "ghost"
  | "danger"
  | "dark"
  | "darkGhost";

export type ButtonSize = "sm" | "md" | "lg" | "icon" | "icon-sm";

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-ink-950 text-cream-50 shadow-sm hover:bg-ink-800 active:bg-ink-900",
  brand:
    "bg-brass-400 text-ink-950 shadow-sm hover:bg-brass-300 active:bg-brass-500",
  secondary:
    "bg-cream-200 text-ink-900 hover:bg-cream-300 active:bg-cream-300",
  outline:
    "border border-ink-950/15 bg-transparent text-ink-900 hover:border-ink-950/25 hover:bg-ink-950/[0.04]",
  ghost: "bg-transparent text-ink-700 hover:bg-ink-950/[0.06]",
  danger:
    "bg-danger-500 text-white shadow-sm hover:bg-danger-600 active:bg-danger-600",
  dark: "bg-cream-50 text-ink-950 hover:bg-cream-200 active:bg-cream-300",
  darkGhost:
    "bg-white/[0.06] text-cream-100 ring-1 ring-inset ring-white/10 hover:bg-white/[0.12]",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "h-9 gap-1.5 rounded-full px-3.5 text-[13px]",
  md: "h-11 gap-2 rounded-full px-5 text-sm",
  lg: "h-12 gap-2 rounded-full px-6 text-[15px]",
  icon: "size-11 rounded-full",
  "icon-sm": "size-9 rounded-full",
};

export function buttonClassName({
  variant = "primary",
  size = "md",
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}) {
  return cn(
    "inline-flex select-none items-center justify-center font-medium transition-colors duration-150 disabled:pointer-events-none disabled:opacity-50",
    variantClasses[variant],
    sizeClasses[size],
    className,
  );
}

export type ButtonProps = React.ComponentPropsWithoutRef<"button"> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    {
      className,
      variant = "primary",
      size = "md",
      loading = false,
      disabled,
      children,
      type = "button",
      ...props
    },
    ref,
  ) {
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        className={buttonClassName({ variant, size, className })}
        {...props}
      >
        {loading ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : null}
        {children}
      </button>
    );
  },
);

import * as React from "react";
import { AlertCircle, CheckCircle2, Info, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils/cn";

export type AlertTone = "info" | "error" | "warning" | "success";

const toneClasses: Record<AlertTone, string> = {
  info: "border-ink-950/10 bg-white/60 text-ink-800",
  error: "border-danger-500/25 bg-danger-500/[0.08] text-danger-600",
  warning: "border-brass-500/30 bg-brass-300/20 text-brass-600",
  success: "border-sage-500/30 bg-sage-200/50 text-ink-800",
};

const toneIcons: Record<AlertTone, React.ComponentType<{ className?: string }>> =
  {
    info: Info,
    error: AlertCircle,
    warning: TriangleAlert,
    success: CheckCircle2,
  };

export function Alert({
  tone = "info",
  title,
  children,
  className,
  action,
}: {
  tone?: AlertTone;
  title?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  action?: React.ReactNode;
}) {
  const Icon = toneIcons[tone];

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm leading-relaxed",
        toneClasses[tone],
        className,
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? (
          <div className={cn(title ? "mt-0.5 text-[13px]" : "text-[13px]")}>
            {children}
          </div>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

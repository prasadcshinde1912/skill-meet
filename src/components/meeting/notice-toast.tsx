import { Info } from "lucide-react";

export function NoticeToast({ message }: { message: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed bottom-24 left-1/2 z-30 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 animate-fade-in rounded-xl border border-white/10 bg-cream-50 px-4 py-2.5 text-[12px] font-medium text-ink-900 shadow-lift sm:bottom-28"
    >
      <span className="flex items-center gap-2">
        <Info className="size-4 shrink-0 text-brass-600" aria-hidden="true" />
        {message}
      </span>
    </div>
  );
}

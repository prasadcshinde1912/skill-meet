import type { ReactNode } from "react";

export function HeaderFrame({
  children,
  sticky,
}: {
  children: ReactNode;
  sticky: boolean;
}) {
  return (
    <header
      className={`${sticky ? "sticky top-0" : "relative"} z-50 border-b border-ink-950/10 bg-cream-50 pt-[env(safe-area-inset-top)]`}
    >
      <div className="spread flex h-17 items-center justify-between gap-2 sm:h-21">
        {children}
      </div>
    </header>
  );
}

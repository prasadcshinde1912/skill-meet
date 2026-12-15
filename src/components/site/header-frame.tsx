"use client";

import * as React from "react";

/**
 * Shared header chrome. The marketing page uses the sticky variant, which
 * condenses progressively as the visitor scrolls (background, shadow, width
 * and height all track `--nav-progress`) while its outer track height stays
 * fixed so no page content ever shifts. It also draws a hairline reading
 * progress indicator. Other pages keep the original static header.
 */
export function HeaderFrame({
  children,
  sticky = false,
}: {
  children: React.ReactNode;
  sticky?: boolean;
}) {
  const headerRef = React.useRef<HTMLElement | null>(null);

  React.useEffect(() => {
    if (!sticky) return;

    const element = headerRef.current;
    if (!element) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = motionQuery.matches;
    let frame = 0;

    const update = () => {
      frame = 0;
      const header = headerRef.current;
      if (!header) return;

      const scrollY = window.scrollY || 0;
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      const pageProgress = Math.min(1, Math.max(0, scrollY / maxScroll));
      const navProgress = reduced
        ? scrollY > 16
          ? 1
          : 0
        : Math.min(1, Math.max(0, scrollY / 140));

      header.style.setProperty(
        "--nav-progress",
        navProgress.toFixed(4),
      );
      header.style.setProperty(
        "--page-progress",
        pageProgress.toFixed(4),
      );
      header.dataset.scrolled = scrollY > 16 ? "true" : "false";
    };

    const requestUpdate = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(update);
    };

    const onMotionPreferenceChange = (event: MediaQueryListEvent) => {
      reduced = event.matches;
      requestUpdate();
    };

    update();
    window.addEventListener("scroll", requestUpdate, { passive: true });
    window.addEventListener("resize", requestUpdate);
    motionQuery.addEventListener("change", onMotionPreferenceChange);

    return () => {
      window.removeEventListener("scroll", requestUpdate);
      window.removeEventListener("resize", requestUpdate);
      motionQuery.removeEventListener("change", onMotionPreferenceChange);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [sticky]);

  if (!sticky) {
    return (
      <header className="relative z-20 mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-5 pb-5 pt-[max(1.25rem,env(safe-area-inset-top))] sm:gap-4 sm:px-8 lg:pb-7 lg:pt-[max(1.75rem,env(safe-area-inset-top))]">
        {children}
      </header>
    );
  }

  return (
    <header
      ref={headerRef}
      data-scrolled="false"
      className="site-header group sticky top-0 z-50 pt-[env(safe-area-inset-top)]"
    >
      <div className="flex h-[4.5rem] w-full items-center justify-center sm:h-[5.5rem]">
        <div className="header-shell">
          <div className="relative z-10 flex w-full items-center justify-between gap-3 sm:gap-4">
            {children}
          </div>
          <span className="header-progress" aria-hidden="true" />
        </div>
      </div>
    </header>
  );
}

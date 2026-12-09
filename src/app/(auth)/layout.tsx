import type { ReactNode } from "react";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative min-h-screen overflow-x-clip">
      <div className="relative overflow-hidden">
        <div
          aria-hidden="true"
          className="paper-grid pointer-events-none absolute inset-0"
        />
        <div
          aria-hidden="true"
          className="hero-glow pointer-events-none absolute -right-40 -top-56 size-[42rem] rounded-full blur-3xl"
        />

        <SiteHeader />
        <main id="main-content">{children}</main>
      </div>
      <SiteFooter />
    </div>
  );
}

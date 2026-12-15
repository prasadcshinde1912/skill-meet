import Link from "next/link";
import {
  ArrowUpRight,
  Github,
  LogIn,
  LogOut,
  UserRound,
} from "lucide-react";

import { logoutAction } from "@/app/auth/actions";
import { Logo } from "@/components/brand/logo";
import { getCurrentUser } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/supabase/config";

const GITHUB_URL = "https://github.com/prasadcshinde1912/SkiillSwaps-Meet";

export async function SiteHeader() {
  const configured = isSupabaseConfigured();
  const user = configured ? await getCurrentUser() : null;
  const signedIn = Boolean(user?.id);

  return (
    <header className="relative z-20 mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-5 pb-5 pt-[max(1.25rem,env(safe-area-inset-top))] sm:gap-4 sm:px-8 lg:pb-7 lg:pt-[max(1.75rem,env(safe-area-inset-top))]">
      <Link
        href="/"
        className="shrink-0 rounded-lg"
        aria-label="SkillSwaps Meet home"
      >
        <Logo />
      </Link>

      <nav
        aria-label="Primary"
        className="hidden items-center gap-8 text-[13px] font-medium text-ink-600 md:flex"
      >
        <Link href="/#meeting" className="transition-colors hover:text-ink-950">
          Meeting
        </Link>
        <Link
          href="/#how-it-works"
          className="transition-colors hover:text-ink-950"
        >
          How it works
        </Link>
        <Link href="/#security" className="transition-colors hover:text-ink-950">
          Security
        </Link>
      </nav>

      <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
        <span className="hidden items-center gap-1.5 rounded-full border border-ink-950/10 bg-white/40 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-500 lg:inline-flex">
          <span className="size-1.5 rounded-full bg-sage-500" />
          Open source
        </span>

        {signedIn ? (
          <>
            <Link
              href="/account"
              aria-label="Account"
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-ink-950/15 px-2.5 text-[13px] font-medium text-ink-900 transition-colors hover:border-ink-950/30 hover:bg-ink-950/[0.04] sm:h-9 sm:px-3.5"
            >
              <UserRound className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Account</span>
            </Link>
            <form action={logoutAction} className="shrink-0">
              <button
                type="submit"
                className="inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[13px] font-medium text-ink-500 transition-colors hover:bg-ink-950/[0.04] hover:text-ink-900 sm:h-9"
                aria-label="Sign out"
              >
                <LogOut className="size-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </form>
          </>
        ) : (
          <Link
            href="/login"
            aria-label="Sign in"
            className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-ink-950/15 px-3 text-[13px] font-medium text-ink-900 transition-colors hover:border-ink-950/30 hover:bg-ink-950/[0.04] sm:h-9 sm:px-3.5"
          >
            <LogIn className="size-3.5" aria-hidden="true" />
            Sign in
          </Link>
        )}

        <a
          href={GITHUB_URL}
          target="_blank"
          rel="noreferrer noopener"
          aria-label="SkillSwaps Meet on GitHub"
          className="inline-flex size-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-ink-950/15 text-[13px] font-medium text-ink-900 transition-colors hover:border-ink-950/30 hover:bg-ink-950/[0.04] sm:h-9 sm:w-auto sm:px-3.5"
        >
          <Github className="size-4 sm:hidden" aria-hidden="true" />
          <span className="hidden sm:inline">GitHub</span>
          <ArrowUpRight className="hidden size-3.5 sm:inline" aria-hidden="true" />
        </a>
      </div>
    </header>
  );
}

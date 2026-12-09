import Link from "next/link";
import {
  ArrowUpRight,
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
    <header className="relative z-20 mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-5 py-5 sm:px-8 lg:py-7">
      <Link href="/" className="rounded-lg" aria-label="SkillSwaps Meet home">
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

      <div className="flex items-center gap-2.5">
        <span className="hidden items-center gap-1.5 rounded-full border border-ink-950/10 bg-white/40 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-500 lg:inline-flex">
          <span className="size-1.5 rounded-full bg-sage-500" />
          Open source
        </span>

        {signedIn ? (
          <>
            <Link
              href="/account"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink-950/15 px-3.5 text-[13px] font-medium text-ink-900 transition-colors hover:border-ink-950/30 hover:bg-ink-950/[0.04]"
            >
              <UserRound className="size-3.5" aria-hidden="true" />
              Account
            </Link>
            <form action={logoutAction}>
              <button
                type="submit"
                className="inline-flex h-9 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium text-ink-500 transition-colors hover:bg-ink-950/[0.04] hover:text-ink-900"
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
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink-950/15 px-3.5 text-[13px] font-medium text-ink-900 transition-colors hover:border-ink-950/30 hover:bg-ink-950/[0.04]"
          >
            <LogIn className="size-3.5" aria-hidden="true" />
            Sign in
          </Link>
        )}

        <a
          href={GITHUB_URL}
          target="_blank"
          rel="noreferrer noopener"
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-ink-950/15 px-3.5 text-[13px] font-medium text-ink-900 transition-colors hover:border-ink-950/30 hover:bg-ink-950/[0.04]"
        >
          GitHub
          <ArrowUpRight className="size-3.5" aria-hidden="true" />
        </a>
      </div>
    </header>
  );
}

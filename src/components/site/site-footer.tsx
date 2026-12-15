import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Logo } from "@/components/brand/logo";

const GITHUB_URL = "https://github.com/prasadcshinde1912/SkiillSwaps-Meet";

export function SiteFooter() {
  return (
    <footer className="border-t border-ink-950/10">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-5 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-10 sm:px-8 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-3">
          <Logo />
          <p className="max-w-sm text-sm leading-relaxed text-ink-500">
            A calm, open-source video meeting platform for classes, teams,
            interviews, workshops and conversations of every kind. Built to plug
            into the SkillSwaps ecosystem.
          </p>
        </div>

        <div className="flex flex-col gap-4 text-sm text-ink-500 sm:flex-row sm:items-center sm:gap-8">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <Link href="/#how-it-works" className="hover:text-ink-950">
              How it works
            </Link>
            <Link href="/#security" className="hover:text-ink-950">
              Security
            </Link>
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-1 hover:text-ink-950"
            >
              GitHub
              <ArrowUpRight className="size-3" aria-hidden="true" />
            </a>
          </div>
          <p className="text-xs text-ink-400">
            MIT licensed · Guest access for open meetings · LiveKit for live rooms
          </p>
        </div>
      </div>
    </footer>
  );
}

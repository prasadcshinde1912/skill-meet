import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  LogOut,
  ShieldCheck,
  Users,
  Video,
} from "lucide-react";
import { logoutAction } from "@/app/auth/actions";
import { AccountProfileForm } from "@/components/auth/account-profile-form";
import { AuthNotConfigured } from "@/components/auth/auth-not-configured";
import { ResendVerification } from "@/components/auth/resend-verification";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/session";
import { listOwnedMeetings } from "@/lib/meetings/repository";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Your account",
  robots: { index: false, follow: false },
};

function formatMeetingDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown date";

  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default async function AccountPage() {
  if (!isSupabaseConfigured()) {
    return (
      <div className="relative min-h-screen overflow-x-clip">
        <div
          aria-hidden="true"
          className="paper-grid pointer-events-none absolute inset-0"
        />
        <SiteHeader />
        <main
          id="main-content"
          className="mx-auto w-full max-w-xl px-5 pb-16 pt-6 sm:px-8 lg:pb-24 lg:pt-10"
        >
          <AuthNotConfigured />
        </main>
        <SiteFooter />
      </div>
    );
  }

  const user = await getCurrentUser();
  if (!user.id) redirect("/login?next=/account");

  const history = await listOwnedMeetings(user.id);
  const displayName = user.displayName ?? "";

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

        <main
          id="main-content"
          className="mx-auto w-full max-w-6xl px-5 pb-16 pt-6 sm:px-8 lg:pb-24 lg:pt-10"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brass-600">
                Your account
              </p>
              <h1 className="mt-2 font-display text-4xl font-semibold leading-tight tracking-[-0.03em] text-ink-950 sm:text-5xl">
                Meetings and details
              </h1>
              <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-ink-500">
                Manage your display name, check your email verification and
                revisit meetings you created.
              </p>
            </div>

            <form action={logoutAction}>
              <Button type="submit" variant="outline" size="sm">
                <LogOut className="size-4" aria-hidden="true" />
                Sign out
              </Button>
            </form>
          </div>

          <div className="mt-8 grid gap-5 lg:grid-cols-[0.88fr_1.12fr]">
            <section className="rounded-2xl border border-ink-950/10 bg-white/55 p-5 shadow-card sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-[15px] font-semibold text-ink-950">
                    Account details
                  </h2>
                  <p className="mt-1 text-[13px] text-ink-500">
                    Signed in with Supabase Auth.
                  </p>
                </div>
                <span className="inline-flex size-9 items-center justify-center rounded-xl bg-ink-950 text-cream-50">
                  <ShieldCheck className="size-4" aria-hidden="true" />
                </span>
              </div>

              <dl className="mt-5 space-y-3 border-y border-ink-950/10 py-4 text-[13px]">
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-ink-500">Email</dt>
                  <dd className="max-w-[15rem] break-all text-right font-medium text-ink-900">
                    {user.email ?? "Not available"}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-ink-500">Email status</dt>
                  <dd>
                    {user.emailVerified ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-sage-200/70 px-2.5 py-1 text-[11px] font-semibold text-ink-700">
                        <CheckCircle2
                          className="size-3.5"
                          aria-hidden="true"
                        />
                        Verified
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-brass-300/40 px-2.5 py-1 text-[11px] font-semibold text-brass-600">
                        <Clock3 className="size-3.5" aria-hidden="true" />
                        Not verified
                      </span>
                    )}
                  </dd>
                </div>
              </dl>

              {!user.emailVerified && user.email ? (
                <div className="mt-4">
                  <Alert tone="warning" className="mb-3">
                    Verify your email to secure your account and enable password
                    recovery.
                  </Alert>
                  <ResendVerification email={user.email} />
                </div>
              ) : null}

              <AccountProfileForm initialDisplayName={displayName} />

              <p className="mt-4 border-t border-ink-950/10 pt-4 text-[11px] leading-relaxed text-ink-500">
                Need to change your password?{" "}
                <Link
                  href="/forgot-password"
                  className="font-semibold text-ink-700 underline underline-offset-2 hover:text-ink-950"
                >
                  Send yourself a secure reset link
                </Link>
                .
              </p>
            </section>

            <section className="rounded-2xl border border-ink-950/10 bg-white/55 p-5 shadow-card sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-[15px] font-semibold text-ink-950">
                    Your meetings
                  </h2>
                  <p className="mt-1 text-[13px] text-ink-500">
                    Rooms you created while signed in.
                  </p>
                </div>
                <span className="inline-flex size-9 items-center justify-center rounded-xl bg-brass-400 text-ink-950">
                  <Video className="size-4" aria-hidden="true" />
                </span>
              </div>

              <div className="mt-5">
                {history.status === "schema-missing" ? (
                  <Alert tone="warning" title="Meeting history isn't set up">
                    Apply the included Supabase migration to enable meeting
                    history. Meeting creation stays disabled until storage is
                    ready, so nothing is silently lost.
                  </Alert>
                ) : null}

                {history.status === "not-configured" ? (
                  <Alert tone="warning" title="Meeting history is unavailable">
                    Supabase persistence is not configured on this server.
                  </Alert>
                ) : null}

                {history.status === "unavailable" ? (
                  <Alert tone="error" title="Meeting history is unavailable">
                    We couldn&apos;t load your meetings right now. Try again in a
                    moment.
                  </Alert>
                ) : null}

                {history.status === "ok" && history.meetings.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-ink-950/15 bg-cream-100/60 px-4 py-8 text-center">
                    <span className="mx-auto inline-flex size-11 items-center justify-center rounded-2xl bg-white/70 text-ink-500 ring-1 ring-inset ring-ink-950/10">
                      <CalendarDays className="size-5" aria-hidden="true" />
                    </span>
                    <p className="mt-3 text-sm font-medium text-ink-900">
                      No meetings yet
                    </p>
                    <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-ink-500">
                      Create a meeting from the home page and it will appear
                      here.
                    </p>
                    <Link
                      href="/#meeting"
                      className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-full bg-ink-950 px-4 text-xs font-semibold text-cream-50 transition-colors hover:bg-ink-800"
                    >
                      Create a meeting
                      <ArrowUpRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                ) : null}

                {history.status === "ok" && history.meetings.length > 0 ? (
                  <ul className="space-y-2.5">
                    {history.meetings.map((meeting) => (
                      <li
                        key={meeting.id}
                        className="rounded-xl border border-ink-950/10 bg-cream-50/80 p-3.5 transition-colors hover:border-ink-950/20 hover:bg-white"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-semibold text-ink-950">
                              {meeting.title}
                            </p>
                            <p className="mt-0.5 truncate font-mono text-[10px] text-ink-400">
                              {meeting.roomName}
                            </p>
                          </div>
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-ink-950/[0.05] px-2 py-1 text-[10px] font-medium text-ink-500">
                            <Users className="size-3" aria-hidden="true" />
                            {meeting.accessMode === "authenticated"
                              ? "Signed-in only"
                              : "Open link"}
                          </span>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-500">
                          <span className="inline-flex items-center gap-1.5">
                            <Clock3 className="size-3" aria-hidden="true" />
                            {formatMeetingDate(meeting.createdAt)}
                          </span>
                          <Link
                            href={`/meeting/${meeting.roomName}`}
                            className="inline-flex items-center gap-1 font-semibold text-ink-700 underline underline-offset-2 hover:text-ink-950"
                          >
                            Open meeting
                            <ArrowUpRight className="size-3" aria-hidden="true" />
                          </Link>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </section>
          </div>
        </main>
      </div>

      <SiteFooter />
    </div>
  );
}

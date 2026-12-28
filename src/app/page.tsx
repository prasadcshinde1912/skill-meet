import {
  ArrowDown,
  ArrowUpRight,
  AudioLines,
  LockKeyhole,
  UserRoundCheck,
  ShieldCheck,
} from "lucide-react";
import { MeetingLobby } from "@/components/landing/meeting-lobby";
import { ScrollExperience } from "@/components/landing/scroll-experience";
import { ScrollWords } from "@/components/landing/scroll-words";
import { Walkthrough } from "@/components/landing/walkthrough";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { getCurrentUser } from "@/lib/auth/session";
import { mediaConfigured } from "@/lib/meetings/video";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isLocalDemo, isMeetingStoreConfigured } from "@/lib/supabase/meetings";

export const dynamic = "force-dynamic";

const safeguards = [
  [
    UserRoundCheck,
    "Choose who can join",
    "Welcome guests with a link or require everyone to sign in.",
  ],
  [
    LockKeyhole,
    "Review arrivals",
    "Review each arrival in the waiting room. Lock the room to stop new joins.",
  ],
  [
    ShieldCheck,
    "Short-lived entry tokens",
    "Entry tokens expire in 60 seconds and work in one room only.",
  ],
] as const;

export default async function HomePage({ searchParams }: PageProps<"/">) {
  const { host } = await searchParams;
  const authConfigured = isSupabaseConfigured();
  const user = authConfigured ? await getCurrentUser() : null;
  const configured =
    mediaConfigured() &&
    (isLocalDemo() || (authConfigured && isMeetingStoreConfigured()));

  return (
    <div className="overflow-x-clip">
      <SiteHeader sticky />
      <ScrollExperience />
      <main id="main-content">
        <section className="hero relative isolate overflow-hidden">
          <div className="signal" aria-hidden data-parallax />
          <div className="spread hero-grid">
            <div className="hero-copy">
              <p className="eyebrow flex items-center gap-2.5" data-entrance>
                <AudioLines size={22} className="text-accent" aria-hidden />
                Open-source video meetings
              </p>
              <h1 className="headline mt-6">
                <ScrollWords text="Meetings," />
                <br />
                <em className="text-accent">
                  <ScrollWords text="made simple." />
                </em>
              </h1>
              <p
                data-entrance
                className="mt-6 max-w-[27rem] text-pretty text-base leading-relaxed tracking-[-.015em] text-ink-500 sm:text-[18px]"
              >
                Bring everyone together with video, screen sharing and chat. One
                link, right in your browser.
              </p>
              <a
                data-entrance
                href="#how-it-works"
                className="group mt-9 hidden items-center gap-3 text-sm font-medium lg:inline-flex"
              >
                <span className="grid size-9 place-items-center rounded-full border border-ink-950/25 transition-colors group-hover:bg-white">
                  <ArrowDown size={16} />
                </span>
                See how it works
              </a>
            </div>
            <div id="meeting" className="relative min-w-0">
              <MeetingLobby
                initialTab={host === "1" ? "create" : "join"}
                configured={configured}
                authConfigured={authConfigured}
                signedIn={Boolean(user?.id)}
                accountName={user?.displayName ?? null}
              />
            </div>
          </div>
        </section>
        <Walkthrough />
        <section
          id="security"
          className="spread grid gap-10 py-20 lg:grid-cols-2 lg:py-32"
        >
          <div>
            <p className="eyebrow mb-6">Security &amp; access</p>
            <h2 className="headline text-[clamp(2.8rem,6vw,5rem)]">
              <ScrollWords text="Your room." />
              <br />
              <em className="text-accent">
                <ScrollWords text="Your rules." />
              </em>
            </h2>
            <a
              href="#meeting"
              className="mt-8 inline-flex items-center gap-3 rounded-full bg-ink-950 px-6 py-3 text-sm font-medium text-white hover:bg-ink-700"
            >
              Back to the lobby <ArrowUpRight size={16} />
            </a>
          </div>
          <div
            className="divide-y divide-ink-950/15 border-y border-ink-950/15"
            data-stagger
          >
            {safeguards.map(([Icon, title, copy]) => (
              <div key={title} className="flex gap-5 py-6">
                <Icon className="mt-1 shrink-0 text-accent" size={21} />
                <div>
                  <h3 className="text-lg font-semibold tracking-tight">
                    {title}
                  </h3>
                  <p className="mt-1 max-w-md text-sm leading-relaxed text-ink-500">
                    {copy}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
        {!configured && (
          <section id="setup" className="spread pb-12">
            <h2 className="text-xl font-semibold">Meeting setup</h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-500">
              Live rooms require a video provider, Supabase Auth and protected meeting
              storage. Administrators should follow MEETING_SECURITY.md for
              server settings, all five migrations and staging checks.
            </p>
          </section>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}

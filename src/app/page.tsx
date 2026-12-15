import type { Metadata } from "next";
import {
  ArrowDown,
  ArrowUpRight,
  Check,
  KeyRound,
  MessagesSquare,
  MonitorUp,
  ShieldCheck,
  Sparkles,
  Timer,
  UserRoundCheck,
  Users,
  Video,
} from "lucide-react";
import { MeetingLobby } from "@/components/landing/meeting-lobby";
import { ScrollExperience } from "@/components/landing/scroll-experience";
import { ScrollWords } from "@/components/landing/scroll-words";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { getCurrentUser } from "@/lib/auth/session";
import { isLiveKitConfigured } from "@/lib/env";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "SkillSwaps Meet — meet, collaborate and connect",
  description:
    "Create a focused video meeting with LiveKit video, screen sharing, participant presence and in-meeting chat. Open source and built for classes, teams, interviews, workshops and everyday conversations.",
};

const GITHUB_URL = "https://github.com/prasadcshinde1912/SkiillSwaps-Meet";

const FEATURES = [
  {
    icon: Video,
    title: "Focus-first video",
    copy: "Adaptive LiveKit streams, active-speaker cues and a clean grid that keeps attention on the conversation.",
  },
  {
    icon: MonitorUp,
    title: "Screen sharing",
    copy: "Present slides, code, designs or a shared document without leaving the meeting or bending the layout.",
  },
  {
    icon: MessagesSquare,
    title: "Chat in context",
    copy: "Real-time messages live beside the room, so questions, links and decisions stay with the conversation.",
  },
  {
    icon: Timer,
    title: "Presence & duration",
    copy: "See who is here, who is speaking, and how long the meeting has been running at a glance.",
  },
];

const STEPS = [
  {
    number: "01",
    title: "Create a meeting",
    copy: "Name the meeting. We create an active LiveKit room and an unguessable invite link.",
  },
  {
    number: "02",
    title: "Share the invite",
    copy: "Guests join from the browser with a name — no installs. Signed-in users can also create their own rooms.",
  },
  {
    number: "03",
    title: "Meet together",
    copy: "Turn on camera and mic, share a screen, chat, and leave when the conversation is done.",
  },
];

export default async function HomePage() {
  const configured = isLiveKitConfigured();
  const authConfigured = isSupabaseConfigured();
  const user = authConfigured ? await getCurrentUser() : null;

  const accessItems = [
    { done: true, label: "Server-only LiveKit API secret" },
    { done: true, label: "Room-scoped, 2-hour participant JWT" },
    { done: true, label: "Zod validation & basic rate limiting" },
    {
      done: authConfigured,
      label: authConfigured
        ? "Supabase sign-in & server-verified sessions"
        : "Supabase sign-in — add credentials to enable",
    },
    {
      done: authConfigured,
      label: authConfigured
        ? "Meeting ownership & access checks"
        : "Meeting ownership — needs Supabase setup",
    },
  ];

  return (
    <div className="relative min-h-screen overflow-x-clip">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[54rem] overflow-hidden"
      >
        <div className="paper-grid absolute inset-0" data-parallax="12" />
        <div
          data-parallax="44"
          className="hero-glow absolute -right-40 -top-56 size-[42rem] rounded-full blur-3xl"
        />
        <div
          data-parallax="-32"
          className="hero-orbit absolute -left-24 top-[30rem] hidden size-[32rem] sm:block"
        />
      </div>

      <SiteHeader sticky />
      <ScrollExperience />

      <main id="main-content">
        <section className="relative mx-auto w-full max-w-7xl px-5 pb-20 pt-8 sm:px-8 lg:pb-28 lg:pt-12">
          <div className="grid items-center gap-12 lg:grid-cols-[1.04fr_0.96fr] lg:gap-16">
            <div className="min-w-0 max-w-xl">
              <div className="animate-fade-up">
                <span className="inline-flex items-center gap-2 rounded-full border border-ink-950/10 bg-white/45 px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-600 backdrop-blur">
                  <Sparkles className="size-3.5 text-brass-600" aria-hidden="true" />
                  Open-source video meetings
                </span>
              </div>

              <h1 className="mt-6 animate-fade-up text-balance font-display text-[2.9rem] font-semibold leading-[1.02] tracking-[-0.035em] text-ink-950 [animation-delay:80ms] sm:text-6xl lg:text-[4.15rem]">
                Meet, collaborate, and{" "}
                <em className="font-medium italic text-brass-600">connect</em>{" "}
                with anyone.
              </h1>

              <p className="mt-6 max-w-lg animate-fade-up text-pretty text-[15px] leading-[1.75] text-ink-600 [animation-delay:160ms] sm:text-base">
                SkillSwaps Meet brings video, screen sharing and chat into one
                focused room — for classes, interviews, team syncs, workshops,
                group discussions or catching up with friends and family.
              </p>

              <ul className="mt-7 grid max-w-lg animate-fade-up gap-2.5 text-[13px] text-ink-700 [animation-delay:240ms] sm:grid-cols-2">
                {[
                  "Camera, mic & screen share",
                  "Live participant presence",
                  "In-meeting chat",
                  "Private, unguessable links",
                ].map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <span className="inline-flex size-4 items-center justify-center rounded-full bg-sage-200 text-ink-700">
                      <Check className="size-2.5" strokeWidth={3} aria-hidden="true" />
                    </span>
                    {item}
                  </li>
                ))}
              </ul>

              <div className="mt-9 flex animate-fade-up flex-wrap items-center gap-x-6 gap-y-3 border-t border-ink-950/10 pt-6 text-xs text-ink-500 [animation-delay:320ms]">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="size-4 text-sage-500" aria-hidden="true" />
                  Server-minted room tokens
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Users className="size-4 text-brass-600" aria-hidden="true" />
                  Built for every conversation
                </span>
                <span className="font-medium text-ink-600">
                  Free · MIT licensed
                </span>
              </div>

              <a
                href="#meeting"
                className="mt-8 inline-flex h-12 w-fit animate-fade-up items-center gap-2 rounded-full bg-ink-950 px-5 text-sm font-medium text-cream-50 shadow-card transition-colors hover:bg-ink-800 [animation-delay:380ms] lg:hidden"
              >
                Start or join a meeting
                <ArrowDown className="size-4" aria-hidden="true" />
              </a>

              <a
                href="#features"
                className="mt-12 hidden w-fit items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-500 transition-colors hover:text-ink-900 lg:inline-flex"
              >
                <span className="scroll-cue-line" aria-hidden="true" />
                Explore what&apos;s inside
              </a>
            </div>

            <div id="meeting" className="relative min-w-0 lg:pl-2">
              <div
                aria-hidden="true"
                className="hero-depth-frame pointer-events-none absolute -inset-4 z-0"
                data-parallax="24"
                style={{ rotate: "-1.2deg" }}
              />
              <div
                aria-hidden="true"
                className="hero-depth-frame-alt pointer-events-none absolute -right-5 top-12 z-0 hidden h-40 w-40 sm:block"
                data-parallax="-22"
                style={{ rotate: "6deg" }}
              />

              {/* Keep the meeting form visible without depending on JS/motion. */}
              <div className="relative z-10 animate-fade-up [animation-delay:100ms]">
                <MeetingLobby
                  configured={configured}
                  authConfigured={authConfigured}
                  signedIn={Boolean(user?.id)}
                  accountName={user?.displayName ?? null}
                />
              </div>
            </div>
          </div>
        </section>
      </main>

      <section
        id="features"
        className="relative overflow-x-clip border-t border-ink-950/[0.06]"
      >
        <div
          aria-hidden="true"
          className="feature-wash pointer-events-none absolute inset-0"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-28 top-32 size-80 rounded-full bg-sage-300/10 blur-3xl"
          data-parallax="-16"
        />

        <div className="relative mx-auto w-full max-w-7xl px-5 py-16 sm:px-8 lg:py-24">
          <div className="max-w-3xl" data-reveal>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brass-600">
              The meeting
            </p>
            <h2 className="mt-3 text-balance font-display text-3xl font-semibold leading-tight tracking-[-0.025em] text-ink-950 sm:text-[2.6rem]">
              <ScrollWords text="Everything your meeting needs. Nothing it doesn't." />
            </h2>
            <p className="mt-4 max-w-2xl text-pretty text-[15px] leading-relaxed text-ink-500">
              A focused toolset for one-to-one calls, team standups, workshops
              and small groups, arranged around the conversation instead of a
              dashboard.
            </p>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:mt-12 lg:grid-cols-4">
            {FEATURES.map(({ icon: Icon, title, copy }, index) => (
              <div
                key={title}
                data-reveal="card"
                style={{ transitionDelay: `${index * 80}ms` }}
                className="h-full"
              >
                <div className="feature-card-depth" data-scroll-depth>
                  <article className="landing-card group relative flex h-full flex-col overflow-hidden rounded-2xl border border-ink-950/10 bg-white/45 p-5 hover:border-ink-950/20 hover:bg-white/70">
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-5 top-0 h-px bg-gradient-to-r from-transparent via-brass-400/60 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                    />

                    <div className="flex items-start justify-between gap-3">
                      <span className="inline-flex size-10 items-center justify-center rounded-xl bg-ink-950 text-cream-50 shadow-sm transition-colors duration-300 group-hover:bg-brass-400 group-hover:text-ink-950">
                        <Icon className="size-[18px]" aria-hidden="true" />
                      </span>
                      <span
                        aria-hidden="true"
                        className="font-display text-[11px] font-semibold tabular-nums text-ink-400/70"
                      >
                        0{index + 1}
                      </span>
                    </div>

                    <h3 className="mt-5 text-[15px] font-semibold text-ink-950">
                      {title}
                    </h3>
                    <p className="mt-2 text-[13px] leading-relaxed text-ink-500">
                      {copy}
                    </p>
                  </article>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section
        id="how-it-works"
        data-scene
        className="how-scene relative overflow-x-clip border-y border-ink-950/10 bg-cream-100/70"
      >
        <div
          aria-hidden="true"
          className="absolute -right-24 top-10 size-72 rounded-full bg-brass-300/10 blur-3xl"
          data-parallax="24"
        />

        <div className="how-scene__sticky">
          <div className="how-scene__inner relative mx-auto w-full max-w-7xl px-5 py-16 sm:px-8 lg:py-24">
            <div className="how-scene__grid grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:items-center lg:gap-16">
              <div data-reveal="left">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brass-600">
                  How it works
                </p>
                <h2 className="mt-3 text-balance font-display text-3xl font-semibold leading-tight tracking-[-0.025em] text-ink-950 sm:text-[2.6rem] lg:text-[2rem] xl:text-[2.6rem]">
                  From invite to
                  <br />
                  <em className="font-medium italic text-ink-600">in the room</em>{" "}
                  in minutes.
                </h2>
                <p className="mt-4 max-w-sm text-pretty text-[15px] leading-relaxed text-ink-500">
                  No downloads. No scheduling maze. Create, share and meet in the
                  browser.
                </p>
                <div aria-hidden="true" className="scene-rail">
                  <span className="scene-rail__fill" />
                </div>
              </div>

              <div className="steps-perspective">
                <ol className="steps-track grid gap-4 sm:grid-cols-3">
                  {STEPS.map((step) => (
                    <li
                      key={step.number}
                      data-scene-step
                      className="how-step h-full"
                    >
                      <div className="how-step-inner">
                        <article className="landing-card relative h-full overflow-hidden rounded-2xl border border-ink-950/10 bg-cream-50/80 p-5">
                          <div className="flex items-center gap-3">
                            <span className="font-display text-2xl font-semibold text-brass-600">
                              {step.number}
                            </span>
                            <span className="h-px flex-1 bg-ink-950/10" />
                          </div>
                          <h3 className="mt-3 text-[15px] font-semibold text-ink-950">
                            {step.title}
                          </h3>
                          <p className="mt-2 text-[13px] leading-relaxed text-ink-500">
                            {step.copy}
                          </p>
                          <span
                            aria-hidden="true"
                            className="absolute inset-x-5 bottom-0 h-px bg-gradient-to-r from-brass-400/0 via-brass-400/35 to-brass-400/0"
                          />
                        </article>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section
        id="security"
        className="mx-auto w-full max-w-7xl px-5 py-16 sm:px-8 lg:py-24"
      >
        <div
          data-reveal="scale"
          className="relative overflow-hidden rounded-[30px] bg-ink-950 text-cream-50 shadow-lift"
        >
          <div
            aria-hidden="true"
            className="security-grid pointer-events-none absolute inset-0"
            data-parallax="12"
          />
          <div
            aria-hidden="true"
            className="security-glow pointer-events-none absolute -right-40 -top-40 size-[34rem] rounded-full blur-2xl"
            data-parallax="42"
          />
          <ShieldCheck
            aria-hidden="true"
            strokeWidth={0.8}
            className="pointer-events-none absolute -bottom-20 -right-12 size-80 text-white/[0.035]"
            data-parallax="-24"
          />

          <div className="relative grid gap-10 p-6 sm:p-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:p-14">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-brass-400">
                <ShieldCheck className="size-4" aria-hidden="true" />
                Security & trust
              </p>
              <h2 className="mt-4 text-balance font-display text-3xl font-semibold leading-tight tracking-[-0.025em] sm:text-[2.7rem]">
                Secure where it counts.
                <br />
                <span className="text-cream-400">Honest about what&apos;s next.</span>
              </h2>
              <p className="mt-5 max-w-md text-sm leading-relaxed text-cream-300">
                LiveKit media credentials never touch the browser. Tokens are
                minted on the server, scoped to one room and expire after two
                hours. Accounts and meeting ownership are verified server-side
                when Supabase is configured.
              </p>

              <ul className="mt-7 space-y-3 text-[13px] text-cream-200">
                <li className="flex items-start gap-2.5">
                  <KeyRound className="mt-0.5 size-4 shrink-0 text-brass-400" aria-hidden="true" />
                  <span className="min-w-0">
                    API secrets stay in server-only environment variables.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brass-400" aria-hidden="true" />
                  <span className="min-w-0">
                    Room existence, input shape, access mode and token grants are
                    validated server-side on every join.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <UserRoundCheck className="mt-0.5 size-4 shrink-0 text-brass-400" aria-hidden="true" />
                  <span className="min-w-0">
                    Supabase sessions are verified with <code>auth.getUser()</code>{" "}
                    — a cookie alone never grants access.
                  </span>
                </li>
              </ul>
            </div>

            <div className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.045] p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-4">
                <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-cream-400">
                  Current access model
                </span>
                <span className="rounded-full bg-brass-400/15 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-brass-300">
                  {authConfigured ? "Accounts" : "Demo"}
                </span>
              </div>

              <ul className="mt-4 space-y-3 text-[13px]">
                {accessItems.map((item) => (
                  <li key={item.label} className="flex items-start gap-2.5">
                    <span
                      className={
                        item.done
                          ? "mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-sage-500/20 text-sage-300"
                          : "mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-white/10 text-cream-500"
                      }
                    >
                      {item.done ? (
                        <Check className="size-2.5" strokeWidth={3} aria-hidden="true" />
                      ) : (
                        <span className="block h-px w-2 bg-current" />
                      )}
                    </span>
                    <span
                      className={`min-w-0 ${item.done ? "text-cream-200" : "text-cream-400"}`}
                    >
                      {item.label}
                    </span>
                  </li>
                ))}
              </ul>

              <p className="mt-5 rounded-xl border border-brass-400/20 bg-brass-400/[0.07] px-3.5 py-3 text-xs leading-relaxed text-brass-200">
                {authConfigured
                  ? "Open meetings welcome guests. Signed-in-only meetings require a verified account, and meeting history is scoped to its owner."
                  : "Guest invite links act as bearer tokens while this demo runs without accounts. Add Supabase credentials for sign-in, ownership checks and meeting history."}
              </p>

              <a
                href={`${GITHUB_URL}#security-measures`}
                target="_blank"
                rel="noreferrer noopener"
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-cream-100 underline decoration-cream-500 underline-offset-4 hover:text-brass-300"
              >
                Read the security notes
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {!configured ? (
        <section
          id="setup"
          className="mx-auto w-full max-w-7xl px-5 pb-8 sm:px-8"
        >
          <div
            data-reveal
            className="rounded-3xl border border-dashed border-brass-500/40 bg-brass-300/[0.12] p-6 sm:p-8"
          >
            <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-12">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brass-600">
                  One step to go live
                </p>
                <h2 className="mt-3 font-display text-2xl font-semibold tracking-[-0.02em] text-ink-950 sm:text-3xl">
                  Connect LiveKit to enable rooms
                </h2>
                <p className="mt-3 max-w-md text-sm leading-relaxed text-ink-600">
                  This instance is running without LiveKit credentials, so room
                  creation and joining are disabled on purpose. Add your own
                  project credentials to <code className="rounded bg-ink-950/5 px-1 py-0.5 text-[13px]">.env.local</code>{" "}
                  and restart the dev server.
                </p>
                <p className="mt-3 text-xs text-ink-500">
                  Get a free project at{" "}
                  <a
                    href="https://cloud.livekit.io"
                    target="_blank"
                    rel="noreferrer noopener"
                    className="font-semibold underline underline-offset-2"
                  >
                    cloud.livekit.io
                  </a>
                  . Never commit the API secret.
                </p>
              </div>

              <div className="min-w-0 rounded-2xl border border-ink-950/10 bg-ink-950 p-5 text-cream-100 shadow-card">
                <pre className="overflow-x-auto text-[12px] leading-6">
                  <code>
                    <span className="text-cream-500"># 1. create your local env file</span>
                    {"\n"}cp .env.example .env.local
                    {"\n\n"}
                    <span className="text-cream-500"># 2. add your LiveKit project values</span>
                    {"\n"}LIVEKIT_URL=wss://your-project.livekit.cloud
                    {"\n"}LIVEKIT_API_KEY=your-api-key
                    {"\n"}LIVEKIT_API_SECRET=your-api-secret
                    {"\n\n"}
                    <span className="text-cream-500"># 3. restart</span>
                    {"\n"}npm run dev
                  </code>
                </pre>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {!authConfigured ? (
        <section
          id="auth-setup"
          className="mx-auto w-full max-w-7xl px-5 pb-20 sm:px-8"
        >
          <div
            data-reveal
            className="rounded-3xl border border-dashed border-sage-500/40 bg-sage-200/30 p-6 sm:p-8"
          >
            <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-12">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-600">
                  Accounts are optional to configure
                </p>
                <h2 className="mt-3 font-display text-2xl font-semibold tracking-[-0.02em] text-ink-950 sm:text-3xl">
                  Add Supabase to enable sign-in
                </h2>
                <p className="mt-3 max-w-md text-sm leading-relaxed text-ink-600">
                  The login, signup, verification, password reset, account and
                  meeting-history flows are implemented. They stay disabled until
                  you connect a Supabase project and apply the included SQL
                  migration. Guest access keeps working in the meantime.
                </p>
                <p className="mt-3 text-xs text-ink-500">
                  No service-role key is required. Add the public URL and anon
                  key only, then allow <code>/auth/callback</code> in your
                  Supabase redirect URLs.
                </p>
              </div>

              <div className="min-w-0 rounded-2xl border border-ink-950/10 bg-ink-950 p-5 text-cream-100 shadow-card">
                <pre className="overflow-x-auto text-[12px] leading-6">
                  <code>
                    <span className="text-cream-500"># 1. add public Supabase keys</span>
                    {"\n"}NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
                    {"\n"}NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
                    {"\n\n"}
                    <span className="text-cream-500">
                      # 2. apply the included migration
                    </span>
                    {"\n"}supabase/migrations/20261207000000_auth_and_meetings.sql
                    {"\n\n"}
                    <span className="text-cream-500"># 3. restart</span>
                    {"\n"}npm run dev
                  </code>
                </pre>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      <div data-reveal>
        <SiteFooter />
      </div>
    </div>
  );
}

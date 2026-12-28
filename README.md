# SkillMeet

**Meetings made simple.**

SkillMeet is an open-source, browser-based video meeting platform for online learning and everyday collaboration. Create a meeting, invite others using a link or room code, and meet directly in the browser.

**[🚀 Open live beta](https://skillmeet.prasadcshinde1912.workers.dev/)** · **[Current source](https://github.com/prasadcshinde1912/skill-meet/tree/security/meet-hardening-dec26)** · **[Report an issue](https://github.com/prasadcshinde1912/skill-meet/issues)**

**STATUS: BETA** · **LICENSE: MIT** · **TYPESCRIPT** · **CLOUDFLARE WORKERS**

> **Development status:** SkillMeet is a hosted beta, not a finalized production release. Current media uses Stream Video and the web application runs on Cloudflare Workers. Existing-account sign-in and meeting creation/joining have been tested by the project owner. Public email verification, Google sign-in, physical-device camera switching and additional call flows still require verification.

## Why SkillMeet?

SkillMeet is designed as part of the SkillSwaps learning ecosystem, but it can also be used independently for student study sessions, mentoring, workshops, interviews and team discussions. The goal is a focused meeting experience with straightforward joining, meaningful host controls, and clear feedback when the browser or network cannot connect.

## Features

### Create and join

- Create a room as an authenticated host.
- Share an invite link or short meeting code.
- Join open meetings as a guest when the host allows it.
- Restrict a meeting to signed-in users, or enable a waiting room.
- Check your display name, camera and microphone before entering the call.
- Show explicit states for invalid invites, waiting, denied, locked and disconnected rooms.

### In the meeting

- Video and audio controls, participant tiles and active-speaker indicators.
- Participant list, in-meeting chat and a meeting timer.
- Screen sharing with the native browser/operating-system picker on supported devices.
- Responsive room controls and panels for desktop and mobile.
- The deployed beta has a camera-switch control; front/back switching still needs real-device verification.

### Host tools

- Admit or reject waiting participants.
- Lock or unlock the room.
- Remove participants and revoke the active admission where supported.
- Mute participants with a consent-based unmute request.
- The security model checks the authenticated owner on the server rather than trusting client-provided host flags.

### Accounts

- Email/password login for existing verified accounts.
- Signup, resend verification and password recovery flows.
- Owner-scoped meeting history and account details.
- Continue with Google is present in the newer deployed UI, but the Google provider must be configured before it works.
- Public verification email delivery requires custom SMTP configuration; the default Supabase sender is not sufficient for a public launch.

## Release and verification status

| Area | Status |
| :--- | :--- |
| Cloudflare Workers beta | Live |
| Existing-account login, meeting creation and joining | Owner-tested |
| Stream Video, guest and waiting-room integration | Implemented; broader real-device checks pending |
| Host moderation, server authorization and database migration | Automated checks completed in development; further live integration testing required |
| Public signup verification | SMTP setup and delivery test pending |
| Google sign-in | UI implemented; provider setup and callback test pending |
| Front/back camera switching | Deployed control; physical-device test pending |
| Screen sharing, reconnect and cross-browser behaviour | Implementation present; full production test matrix pending |

## Technology

| Layer | Technology |
| :--- | :--- |
| Web application | Next.js App Router, React, TypeScript |
| Styling and motion | Tailwind CSS, responsive UI and scroll animations |
| Real-time media | Stream Video SDK / WebRTC |
| Identity | Supabase Auth, server-verified session |
| Meeting state | PostgreSQL, Supabase server APIs |
| Deployment | Cloudflare Workers with OpenNext |
| Validation and quality | Zod, TypeScript, ESLint, Node test runner |

## Architecture

```text
Browser
  ├─ Landing page / invite resolution
  ├─ Auth / pre-join / waiting room
  └─ Meeting experience
       │
       ├── HTTPS → Cloudflare Worker / Next.js routes
       │              ├─ Verify Supabase session or signed guest
       │              ├─ Validate requests and apply shared rate limits
       │              ├─ Check room ownership and admission policy
       │              ├─ Reserve participant capacity in PostgreSQL
       │              └─ Issue short-lived Stream media credentials
       │
       └── WebRTC → Stream Video
                      ├─ Media tracks and participant presence
                      ├─ Private call membership and moderation
                      └─ Ephemeral in-room chat events
```

Media connects directly to the video provider. The application backend handles authorization, policy, token issuance, shared state and moderation. Browser clients do not receive server-side API secrets.

## Security approach

- Account ownership, meeting membership and host actions are checked server-side.
- Guest invitations do not automatically grant host privileges.
- Waiting-room requests are bound to the meeting and requester and use expiring, single-use admission.
- Admission and capacity reservations use transactional database operations.
- Shared PostgreSQL rate limiting protects relevant meeting endpoints.
- Application-issued media credentials are short-lived and refreshed only after server-side checks.
- Public web configuration is separated from server-only secrets.
- Existing database history requires careful migration; earlier client versions are incompatible with the security migration.
- The beta is not a security audit guarantee. Provider revocation, reconnect and real integration behaviour still need staging and live verification.

Read the [security rollout notes](https://github.com/prasadcshinde1912/skill-meet/blob/security/meet-hardening-dec26/MEETING_SECURITY.md) and [Stream staging guide](https://github.com/prasadcshinde1912/skill-meet/blob/security/meet-hardening-dec26/STREAM_STAGING.md) before deploying.

## Development branch

The default `main` code in this repository is a **historical implementation**; the current SkillMeet source and Workers configuration are on:

**[security/meet-hardening-dec26](https://github.com/prasadcshinde1912/skill-meet/tree/security/meet-hardening-dec26)**

The hosted beta may contain additional changes that are still being verified locally before being pushed. Do not deploy legacy main code against the migrated production database or treat it as the current release.

## Getting started

### Requirements

- Node.js 22, using the version pinned in `.nvmrc`.
- npm.
- An isolated test Supabase project and Stream Video application.
- PostgreSQL server binaries for the disposable database tests (see the security guide).

### 1. Clone the current development branch

```bash
git clone --branch security/meet-hardening-dec26 https://github.com/prasadcshinde1912/skill-meet.git
cd skill-meet
npm ci
```

### 2. Configure local development

Copy the example environment template:

```bash
cp .env.example .env.local
```

Set the applicable Stream and Supabase values in ignored `.env.local`:

```dotenv
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-publishable-key
SUPABASE_SECRET_KEY=your-server-only-supabase-secret
NEXT_PUBLIC_STREAM_API_KEY=your-public-stream-key
STREAM_API_SECRET=your-server-only-stream-secret
MEET_VIDEO_PROVIDER=stream
```

Never publish real credentials or use production keys and databases in local testing. Only the public fields belong in browser/build configuration. Follow the staged migration and provider permission requirements before creating rooms; use a private Stream call type, restricted participant grants and the exact local or deployed callback URL. Configure transactional SMTP and Google OAuth separately when required.

### 3. Run

```bash
npm run dev
```

Open `http://localhost:3000` and test with separate browser profiles. For physical devices, use a trusted HTTPS staging environment because camera and microphone access require secure browser contexts.

### 4. Validate your changes

```bash
npm run typecheck
npm run lint
npm test
# Requires local PostgreSQL binaries:
npm run test:db
# Build and dry-run bundle (does not deploy):
npm run workers:build
npm run workers:bundle
```

The optional local Stream test harness exercises real test-provider calls using disposable database fixtures; it can consume provider quota. See [STREAM_STAGING.md](https://github.com/prasadcshinde1912/skill-meet/blob/security/meet-hardening-dec26/STREAM_STAGING.md). Do not run the harness or migrations against production.

## Deployment

The current hosted beta is deployed on Cloudflare Workers. OpenNext packages the Next.js SSR application and static assets.

- Configure the exact canonical HTTPS origin and public build variables.
- Store Supabase and Stream secrets only in the Worker runtime's encrypted secrets.
- Run type checks, regression tests, the Workers dry run and staging call tests.
- Validate the database migration, provider grants, guest admission, screen sharing, refresh/reconnect and host moderation before a production rollout.
- Review free-tier provider limits and resource usage.

[Cloudflare Workers deployment notes](https://github.com/prasadcshinde1912/skill-meet/blob/security/meet-hardening-dec26/WORKERS.md) · [Stream configuration](https://github.com/prasadcshinde1912/skill-meet/blob/security/meet-hardening-dec26/STREAM_STAGING.md)

The older hosting and media-provider instructions were superseded. They are retained in [historical documentation](https://github.com/prasadcshinde1912/skill-meet/blob/8c24f2cdfc96aa95ea12a74213e2e8af2d35ae5e/README.md) only for reference; the old deployment is paused.

## Roadmap

- Complete signup email delivery and Google authentication.
- Verify camera switching and phone/laptop audio and video.
- Expand live-browser regression checks for reconnect and moderation.
- Finish the development-to-release branch review and document deployment.
- Continue integrating online meetings with the SkillSwaps learning experience.

## Contributing

Feedback, issue reports and improvements are welcome. Work from the current development branch, keep credentials and personal test data out of commits, use an isolated environment and include relevant tests. Open a pull request for review rather than changing the production configuration directly.

## License

MIT — see [LICENSE](LICENSE).

**Built by [Prasad Shinde](https://github.com/prasadcshinde1912).** · [Portfolio](https://prasadshinde.pages.dev/)

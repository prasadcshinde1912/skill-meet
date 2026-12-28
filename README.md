# SkillMeet

**SkillMeet** (formerly SkillSwaps Meet) is an open-source browser-based video meeting platform for learning, interviews, teams and everyday conversations.

[**Live beta →**](https://skillmeet.prasadcshinde1912.workers.dev/)

> **Beta:** The hosted site uses Stream Video on Cloudflare Workers, with Supabase Auth and PostgreSQL. Existing-account sign-in and meeting creation/joining have been tested by the project owner. Public email verification, Google sign-in and physical-device camera switching are not yet fully verified. Some deployed refinements are being tested locally before they are pushed to GitHub.

## Features

- Create meetings with verified account ownership; join with an invite link or short code.
- Open meetings can admit guests; restricted meetings require authentication.
- Waiting-room approval and rejection, host lock/removal/microphone controls.
- Browser camera and microphone controls, participant grid, chat and screen sharing where supported.
- Responsive landing page, pre-join screen, meeting controls and account history.

## Stack

Next.js 16 · React 19 · TypeScript · Tailwind CSS · Stream Video SDK · Supabase Auth/Postgres · Cloudflare Workers (OpenNext).

The older LiveKit adapter is reserved for rollback/development. Daily is not an active provider. Do not use the paused Vercel deployment or the legacy main branch with the migrated production database.

## Local setup

Use the Node version in `.nvmrc`. Install dependencies with `npm ci`.

Use an **isolated staging Supabase project and Stream app**, not the live database or credentials. Follow [the security migration checkpoint](MEETING_SECURITY.md) and [Stream staging guide](STREAM_STAGING.md). Configure a private, permission-checked Stream call type and restricted participant role using the documented staging workflow.

Copy `.env.example` to ignored `.env.local` and set the applicable values. Stream-mode development needs:

```dotenv
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-publishable-key
SUPABASE_SECRET_KEY=your-server-only-secret-key
NEXT_PUBLIC_STREAM_API_KEY=your-public-stream-key
STREAM_API_SECRET=your-server-only-stream-secret
MEET_VIDEO_PROVIDER=stream
```

`SUPABASE_SECRET_KEY` and `STREAM_API_SECRET` are server-only. Never include real values in README, GitHub, logs or browser bundles. Apply the SQL migrations only to a verified, backed-up staging database first; see the security checkpoint. Configure Supabase Auth redirect allowlists, an SMTP sender for public verification emails, and Google OAuth only if required. Never bypass email verification to make signup appear functional.

```sh
npm run dev
npm run typecheck
npm run lint
npm test
```

The database test uses a disposable PostgreSQL cluster when server binaries are available. Run `npm run test:db` with the prerequisites in the security guide. The separate local Stream test harness can create real provider test calls; read its staging guide first.

## Cloudflare Workers

Use the public-only `.env.workers.example` template and the exact HTTPS origin for the intended deployment. Keep private values solely in the Worker runtime secrets. Run `npm run workers:build` and `npm run workers:bundle` (dry run). Do not publish a smoke build or the local test harness. Verify the account, Worker name, authentication, permissions, media provider quotas and production call flows before a new rollout. See [Workers deployment and security notes](WORKERS.md), using the Stream-specific requirements in [STREAM_STAGING.md](STREAM_STAGING.md).

The previous [LiveKit/Vercel-era README](https://github.com/prasadcshinde1912/skill-meet/blob/a056cf346371e7f639e1ac03c5a76a4f076a6541/README.md) is historical reference only. Some older deployment notes and example environment comments refer to LiveKit/Daily; the Stream staging guide and security checkpoint take precedence.

## License

[MIT](LICENSE)

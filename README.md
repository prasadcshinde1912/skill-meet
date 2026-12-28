# SkillSwaps Meet

**SkillSwaps Meet** — an open-source, general-purpose video meeting platform for
classes, teams, interviews, workshops, group discussions, family calls and
everyday conversations.

A focused, browser-based meeting room built with Next.js, TypeScript, Tailwind CSS,
LiveKit WebRTC and Supabase Auth. Create a room, share the invite link, check your
camera and mic in a pre-join screen, then meet with live video, screen sharing,
participant presence and in-meeting chat.

> **Phase 3 status — host controls implemented, backend credentials not supplied**
>
> Authentication, meeting ownership, the waiting room, participant removal and
> meeting lock/unlock are implemented against Supabase Auth, Supabase Postgres
> (with RLS) and trusted LiveKit server APIs. This repository was prepared
> **without** Supabase or LiveKit credentials, so neither real authentication nor
> real media has been validated end-to-end here. The UI shows explicit setup
> states instead of pretending those services work. Follow
> [Manual verification](#manual-verification) after adding your own credentials.
>
> Guest access to open meetings still works. Creating or moderating a meeting
> requires a signed-in owner once Supabase is configured.

---

## What works

### Meetings

- **Create a meeting** — server-side validation, optional access mode, LiveKit
  RoomService room creation, unguessable room slug, 15-minute empty-room timeout.
- **Join by invite link or room code** — resolves active rooms on the server and
  rejects unknown/expired rooms.
- **Pre-join check** — camera preview, camera/mic preferences, display name, clear
  permission-denied and no-camera states.
- **Live meeting room** — camera grid, active-speaker highlight, local mirroring,
  participant list, mic/camera state and a clean layout.
- **Camera & microphone controls** — publish/unpublish via LiveKit.
- **Screen sharing** — guided picker for an entire screen, a window or a browser
  tab, with a clear presenting/stop state and graceful unsupported, cancelled and
  denied states. The browser/OS picker still makes the final source choice.
- **In-meeting chat** — real-time LiveKit data-channel chat with unread indicator;
  not persisted.
- **Meeting duration** — live `HH:MM:SS` timer from the moment the room connects.
- **Leave meeting** — confirmation dialog, clean disconnect and rejoin screen.
- **Responsive UI** — desktop control bar and collapsible sidebar; mobile drawers,
  safe-area spacing and compact controls.
- **Guest access** — open meetings can be joined without an account.
- **Access modes** — hosts choose “Anyone with the link” or “Signed-in users only”.
- **Waiting room** — new meetings can require host approval. Non-owners see clear
  waiting, admitted, rejected, locked, expired and connection states; no camera,
  mic or room media is connected until the host admits them.
- **Host moderation** — the authenticated owner sees waiting participants, can
  admit or reject them, remove a participant after a confirmation dialog, and
  lock/unlock the meeting. Removed participants are disconnected and their current
  token is revoked.
- **Server-enforced controls** — lock, waiting-room policy and ownership live in
  server-written LiveKit room metadata and Supabase rows. Client flags, participant
  metadata and a known room code never grant host privileges.
- **Honest states** — LiveKit not configured, room not found, service error, token
  failure, rate limit, permission denied, meeting locked, reconnect, unsupported
  screen share.

### Accounts

- **Signup** — email, password and display name, with client and server validation.
- **Email verification** — Supabase confirmation link exchanged at `/auth/callback`.
- **Login** — email/password sign-in with resend-verification support.
- **Forgot password** — privacy-preserving reset request.
- **Password reset** — secure recovery session, password update, other sessions
  revoked.
- **Logout** — server-side Supabase sign-out and cookie clearing.
- **Protected account page** — `/account` is checked by the proxy and independently
  verified in the page with `auth.getUser()`.
- **Account details** — display name update and email-verification status.
- **Meeting history** — meetings created while signed in, scoped to the owner by
  row-level security.
- **Meeting ownership** — the owner id is written to server-controlled LiveKit room
  metadata and Supabase. Host actions require a verified Supabase session plus that
  trusted owner id; knowing a room id never grants host privileges.

### Product positioning

The app is no longer student-only. Landing copy, lobby labels, meeting states, chat
labels, README and metadata describe a general-purpose meeting platform. Educational
features such as screen sharing, small-group video and chat are retained because they
are useful for every kind of meeting.

## Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router) + React 19 |
| Language | TypeScript (strict) |
| Styling | Tailwind CSS v4, local variable fonts (Inter + Fraunces) |
| Media | LiveKit (`livekit-client`, `@livekit/components-react`) |
| Server SDK | `livekit-server-sdk` (server-only) |
| Auth | Supabase Auth (`@supabase/ssr`, `@supabase/supabase-js`) |
| Persistence | Supabase Postgres with row-level security |
| Validation | Zod (shared client/server schemas) |
| Icons | Lucide |
| Tests | TypeScript, ESLint, production build (no browser E2E suite yet) |

## Architecture

```
Browser
  ├─ Landing / create + join forms (client)
  ├─ /login, /signup, /forgot-password, /reset-password
  ├─ /account (protected)
  ├─ POST /api/rooms ─────────────┐
  ├─ POST /api/token ─────────────┤
  ├─ POST /api/waiting/status ────┤
  ├─ GET/POST /api/meetings/[room]/moderation
  │                               ▼
  │                     Next.js route handlers / Server Actions (Node runtime)
  │                       ├─ Origin + content-type checks
  │                       ├─ Zod validation
  │                       ├─ in-memory rate limit
  │                       ├─ getCurrentUser() → Supabase auth.getUser()
  │                       ├─ meeting access + ownership checks
  │                       ├─ waiting-room repository (RLS + narrow RPCs)
  │                       ├─ meeting history / controls repository (RLS)
  │                       └─ LiveKit RoomService / AccessToken
  │                               │
  │                               ▼
  │                     LiveKit server / LiveKit Cloud
  │                               ▲
  └─ /meeting/[room] ─────────────┘
       PreJoin → server token → LiveKitRoom (WebRTC A/V + data chat)
```

**Secret boundaries:**

- `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` exist only in server-only modules.
  The browser receives a short-lived, room-scoped JWT and the WebSocket URL.
- `DAILY_API_KEY` is reserved for server-side Daily API calls and must remain
  server-only. There is no `NEXT_PUBLIC_DAILY_*` variable, and the key must never
  appear in client code, logs or API responses. The app does not call Daily yet;
  LiveKit remains the active media provider.
- Supabase uses the public project URL and publishable/anon key only. **No
  service-role key is used.** All database access goes through the signed-in
  user’s session and RLS.
- Auth sessions are stored in cookies by `@supabase/ssr`. The server verifies the
  token with `auth.getUser()`; a cookie alone is never treated as authentication.

### Folder structure

```
src/
├─ app/
│  ├─ page.tsx                      # Landing + create/join lobby
│  ├─ layout.tsx
│  ├─ globals.css                   # Tailwind theme + design tokens
│  ├─ (auth)/
│  │  ├─ layout.tsx                 # Shared auth page frame
│  │  ├─ login/page.tsx
│  │  ├─ signup/page.tsx
│  │  ├─ forgot-password/page.tsx
│  │  └─ reset-password/page.tsx
│  ├─ account/page.tsx              # Protected account + meeting history
│  ├─ auth/
│  │  ├─ actions.ts                 # logout + display-name Server Actions
│  │  └─ callback/route.ts          # PKCE email/reset callback
│  ├─ api/
│  │  ├─ rooms/route.ts             # POST create room
│  │  ├─ token/route.ts             # POST mint participant token (waiting/lock gate)
│  │  ├─ waiting/status/route.ts    # POST poll one waiting-room request
│  │  └─ meetings/[room]/moderation/route.ts
│  │                                # GET host state + POST lock/admit/reject/remove
│  ├─ meeting/[room]/
│  │  ├─ page.tsx                   # Server room lookup + access check
│  │  └─ loading.tsx
│  ├─ error.tsx
│  ├─ not-found.tsx
│  └─ icon.svg
├─ components/
│  ├─ auth/                         # Auth cards, forms, setup states
│  ├─ brand/                        # Logo mark + wordmark
│  ├─ landing/                      # Meeting lobby forms
│  ├─ meeting/                      # Pre-join, waiting room, stage, host UI
│  ├─ site/                         # Header/footer
│  └─ ui/                           # Button, input, select, alert, modal, spinner
├─ lib/
│  ├─ api/errors.ts                 # Client-safe API error parser
│  ├─ auth/
│  │  ├─ access.ts                  # Meeting access + ownership decisions
│  │  ├─ redirect.ts                # Safe post-auth redirects
│  │  ├─ session.ts                 # Verified getCurrentUser()
│  │  └─ validation.ts              # Shared auth form schemas
│  ├─ client/use-stored-display-name.ts
│  ├─ env.ts                        # server-only LiveKit env parsing
│  ├─ livekit/server.ts             # server-only room + token service
│  ├─ meetings/repository.ts        # server-only history, controls, waiting requests (RLS)
│  ├─ security/
│  │  ├─ http.ts                    # origin guard + API errors
│  │  └─ rate-limit.ts              # in-process limiter
│  ├─ supabase/
│  │  ├─ config.ts                  # public config detection
│  │  ├─ client.ts                  # browser client
│  │  └─ server.ts                  # cookie-backed server client
│  ├─ utils/                        # cn, formatting
│  └─ validation/meeting.ts         # shared Zod schemas
├─ proxy.ts                         # Supabase session refresh + route guard
supabase/
└─ migrations/
   ├─ 20261207000000_auth_and_meetings.sql
   ├─ 20261207001000_host_controls.sql
   ├─ 20261207002000_fix_waiting_rpc_resolution.sql
   └─ 20261207003000_invite_codes.sql
```

## Getting started

### Prerequisites

- Node.js **22 or newer LTS** (required by `@supabase/supabase-js` 2.120+). The
  repository pins Node 22.23.5 in `.nvmrc`; run `nvm use` before installing.
- npm 10+
- A LiveKit project — [LiveKit Cloud](https://cloud.livekit.io) (free tier) or a
  self-hosted LiveKit server reachable over `wss://`.
- A Supabase project — [supabase.com](https://supabase.com) (free tier is enough).

### 1. Install

```bash
npm install
```

### 2. Create your environment file

```bash
cp .env.example .env.local
```

If `.env.local` already exists, **do not overwrite it**. Keep your working Supabase
and LiveKit values and add any missing keys from `.env.example` manually.
`.env.local` is ignored by Git; `.env.example` contains safe placeholders only.

### 3. Configure LiveKit

```dotenv
LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=your-livekit-api-key
LIVEKIT_API_SECRET=your-livekit-api-secret
```

| Variable | Required | Exposure | Purpose |
| --- | --- | --- | --- |
| `LIVEKIT_URL` | Yes for live rooms | Server env; room URL returned to the browser | LiveKit WebSocket URL. `https://` / `http://` are normalized to `wss://` / `ws://`. |
| `LIVEKIT_API_KEY` | Yes for live rooms | **Server only** | Signs participant JWTs and calls RoomService. |
| `LIVEKIT_API_SECRET` | Yes for live rooms | **Server only** | Never sent to the client. Never commit it. |

There are no public LiveKit secrets and no `NEXT_PUBLIC_LIVEKIT_*` variables.
Placeholder values from `.env.example` are rejected by the server-side configuration
check, so live rooms stay disabled until all three values are replaced.

### 4. Configure Supabase Auth

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
NEXT_PUBLIC_SITE_URL=https://your-production-domain
```

These three values are public by design. **Do not add a service-role key** to this
app; it is not used.

`NEXT_PUBLIC_SITE_URL` is the public origin used in Supabase verification and
password-recovery emails. Use the exact production HTTPS origin when deployed and
`http://localhost:3000` for local development. It is inlined at build time, so set
it in Vercel **before** redeploying. When it is unset, the app falls back to the
current browser origin (and `http://localhost:3000` on the server), which is only
safe for local development.

#### 4a. Apply the database migration manually

The app does **not** apply migrations automatically. Apply the migration files in
order:

1. `supabase/migrations/20261207000000_auth_and_meetings.sql`
2. `supabase/migrations/20261207001000_host_controls.sql`
3. `supabase/migrations/20261207002000_fix_waiting_rpc_resolution.sql`
4. `supabase/migrations/20261207003000_invite_codes.sql`

```bash
# If you use the Supabase CLI and have linked your project:
supabase db push
```

Or paste each SQL file into **Supabase Dashboard → SQL Editor → New query** and run
them in that order.

The first migration creates `public.meetings`, enables RLS, adds owner-only
select/insert/delete policies, and grants access to the `authenticated` role. The
second adds meeting lock/waiting-room columns, a `meeting_waiting_requests` table,
owner-only select/update policies, and three narrow security-definer RPCs for guests
to create, check and redeem (single-use) their own waiting request. Guests never get
direct table access, and no service-role key is used. The third fixes the RPCs'
`search_path` so they can reach Supabase's `extensions` schema, where `pgcrypto`
(`digest`, `gen_random_bytes`) is installed, and expires pending requests when they
are checked rather than only when a new request arrives. The fourth adds a unique,
backfilled 6-character `invite_code` to every meeting plus two narrow
security-definer RPCs: one resolves a code to its internal room name, and one reads
the code for a known room name. The code is only a meeting identifier; access
modes, locks, waiting-room approval and host ownership are still checked on every
join.

> **If you applied the host-controls migration before the resolution fix**, the
> waiting-room RPCs fail with `42883 function digest(text, unknown) does not exist`.
> Apply migration `20261207002000` immediately. It only adjusts the existing
> functions and is safe to run again; pending request rows are not changed except
> for age-based expiry. Fresh installs just run all four files in order.

> Authenticated meeting creation requires this table. If it is missing, the API
> returns `503 MEETING_STORAGE_NOT_CONFIGURED` instead of silently creating a meeting
> with no history. The account page shows the same honest state.

#### 4b. Configure Auth URLs and email

In **Supabase Dashboard → Authentication → URL Configuration**:

- **Site URL:** the production HTTPS origin, for example
  `https://skiill-swaps-meet.vercel.app`. Do **not** leave this as
  `http://localhost:3000` in a deployed project: Supabase falls back to the Site
  URL whenever a redirect target is not allow-listed, and that is what makes a
  verification email open `localhost` on a phone.
- **Redirect URLs:** add the full callback URLs (not just the site root):
  - `https://your-production-domain/auth/callback`
  - `http://localhost:3000/auth/callback`

  Supabase matches redirect targets by exact path unless a wildcard is used. A
  trailing-slash root entry such as `https://your-production-domain/` does **not**
  match `/auth/callback`. If you prefer one entry per environment, use
  `https://your-production-domain/**` and `http://localhost:3000/**` instead.

In **Authentication → Providers → Email**, keep Email enabled. Email confirmation is
recommended. If you disable it for local testing, signup returns an active session
immediately; the UI supports both modes.

Supabase’s built-in email service is rate-limited and intended for development. For
production, configure your own SMTP provider in Supabase.

The confirmation, invite, magic-link, email-change and recovery templates must link
to `{{ .ConfirmationURL }}`:

```html
<a href="{{ .ConfirmationURL }}">Confirm your email</a>
```

```html
<a href="{{ .ConfirmationURL }}">Reset your password</a>
```

`{{ .ConfirmationURL }}` redirects through Supabase and then to
`/auth/callback?next=…` with a one-time code or token hash. Do not replace it with
`{{ .SiteURL }}` (that is only the bare origin and creates no session) or with
`{{ .RedirectTo }}` (it can be empty). No custom template is required for the
included flow.

#### 4c. Restart

```bash
npm run dev
```

Open <http://localhost:3000>. If Supabase or LiveKit is missing, the landing page
shows a setup card and the affected actions stay disabled.

### 5. Configure Daily video API

> **Preparation only:** Daily is not wired into the app yet. LiveKit remains the
> active video provider and the meeting UI is unchanged. `DAILY_API_KEY` is stored
> now so the upcoming server-side Daily integration can be configured locally and
> on Vercel without exposing credentials.

1. Sign in at [dashboard.daily.co](https://dashboard.daily.co) with a Daily
   account that has **Admin** access to the domain. Only an Admin can view,
   create or rotate API keys.
2. Open **Developers → API keys**.
3. Copy an existing key, or create/rotate a key dedicated to this project. Treat
   it like a password and never expose it to the browser.
4. Paste it into `.env.local` after `DAILY_API_KEY=` (the key is currently empty
   there), replacing the placeholder from `.env.example`:

```dotenv
DAILY_API_KEY=your-daily-api-key
```

| Variable | Required | Exposure | Purpose |
| --- | --- | --- | --- |
| `DAILY_API_KEY` | Reserved for the upcoming Daily integration | **Server only** | Authenticates Daily REST API requests. Never prefix it with `NEXT_PUBLIC_`, log it, or include it in API responses. |

There is no `NEXT_PUBLIC_DAILY_API_KEY` or any other `NEXT_PUBLIC_DAILY_*`
variable. When the Daily integration is implemented, read `DAILY_API_KEY` only in
server-only modules (`import "server-only"`), never in client components.

### 6. Test on a phone over HTTPS (local network)

Browsers only expose `getUserMedia` (camera/microphone) in a secure context.
`http://localhost` is secure, but `http://<LAN-IP>:3000` is not, so Android
Chrome/Brave blocks camera and microphone access on the LAN URL. Use HTTPS when
testing from the phone.

`scripts/dev-https.sh` detects the laptop's current LAN IPv4 address, generates a
`mkcert` certificate for `localhost`, `127.0.0.1`, `::1` and that address
(regenerating it when DHCP changes the address), exports the public CA
certificate for Android, and starts `next dev` over HTTPS on `0.0.0.0`.

One-time laptop setup:

```bash
sudo apt install mkcert libnss3-tools
mkcert -install        # asks for your sudo password; trusts the local CA
```

Start the server:

```bash
npm run dev:https
```

The command prints the exact URL, for example `https://10.113.76.51:3000`. Open
that URL on the phone.

#### Trust the certificate on Android

The phone must trust the `mkcert` root CA, otherwise Chrome/Brave shows a
certificate warning and `getUserMedia` stays blocked. `certificates/rootCA.crt`
is the **public** CA certificate and is safe to transfer. Never copy
`rootCA-key.pem` (it stays in `mkcert -CAROOT`) or commit anything in
`certificates/`.

1. Get `certificates/rootCA.crt` onto the phone (USB/Quick Share), or serve only
   that public file temporarily:
   ```bash
   python3 -m http.server 8080 --directory certificates
   ```
   then open `http://<LAN-IP>:8080/rootCA.crt` on the phone.
2. Compare the SHA-256 fingerprint with the laptop:
   ```bash
   openssl x509 -in certificates/rootCA.pem -noout -fingerprint -sha256
   ```
3. Install it: **Settings → Security & privacy → More security & privacy →
   Encryption & credentials → Install a certificate → CA certificate → Install
   anyway**, then choose `rootCA.crt`. The exact wording varies by Android
   version/OEM; on older releases it is under **Settings → Security → Encryption
   & credentials**. A screen-lock PIN is required.
4. Open the HTTPS URL in Chrome or Brave. The certificate should be valid and
   `window.isSecureContext` should be `true` in the browser console.

On the first join, allow camera and microphone when the browser asks. If you
previously denied them, reset the site permissions in Chrome/Brave
(**⋮ → Settings → Site settings**) and check **Android Settings → Apps →
Chrome/Brave → Permissions**. If Chrome still shows a certificate warning after
installing the CA, force-stop and reopen the browser.

Chrome and Brave on Android trust user-installed CAs; most native apps do not.
Keep the CA installed only while testing, then remove it under **Settings →
Security → Encryption & credentials → User credentials** (or your OEM's
equivalent) and optionally run `mkcert -uninstall` on the laptop.

If you sign in from the phone, also add
`https://<LAN-IP>:3000/auth/callback` to **Supabase → Authentication → URL
Configuration → Redirect URLs** using the same address.

### 7. Verify before using real participants

```bash
npx tsc --noEmit
npm run lint
npm run build
```

Then follow [Manual verification](#manual-verification). It requires valid Supabase
and LiveKit credentials.

## Deploying to Vercel

Import the repository into Vercel as a Next.js project (default build command
`npm run build`, default output handled by Next.js). Do not upload or commit
`.env.local`; configure the same variables directly in **Vercel → Project → Settings
→ Environment Variables** for each environment you use (Production, Preview,
Development). Mark secret values as sensitive where your Vercel plan supports it.

| Variable | Environments | Exposure | Notes |
| --- | --- | --- | --- |
| `LIVEKIT_URL` | All | Public runtime config | `wss://…` URL; also returned to the browser as the room URL. |
| `LIVEKIT_API_KEY` | All | **Server only** | LiveKit API key; never prefix with `NEXT_PUBLIC_`. |
| `LIVEKIT_API_SECRET` | All | **Server only** | LiveKit API secret; never prefix with `NEXT_PUBLIC_`. |
| `NEXT_PUBLIC_SUPABASE_URL` | All | Public | Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | All | Public | Supabase anon/publishable key. Never add a service-role key. |
| `NEXT_PUBLIC_SITE_URL` | Production / Preview / local | Public | Exact HTTPS origin for auth email redirects. Inlined at build time, so change it **before** redeploying. |
| `DAILY_API_KEY` | All (server runtime) | **Server only** | Reserved for server-side Daily API calls. Add it in Vercel only; never name it `NEXT_PUBLIC_DAILY_API_KEY` or expose it to client code, logs or API responses. |

Notes:

- `NEXT_PUBLIC_*` values are embedded at build time. After changing
  `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL` or
  `NEXT_PUBLIC_SUPABASE_ANON_KEY`, trigger a new deployment.
- Server-only variables (`LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`,
  `DAILY_API_KEY`) are read by server code only and must not be prefixed with
  `NEXT_PUBLIC_`.
- Update **Supabase → Authentication → URL Configuration** with the production
  origin and `/auth/callback` URL as described in section 4b.
- For the optional Vercel CLI flow, add secrets interactively (so they are not
  written to shell history), for example:
  ```bash
  vercel env add DAILY_API_KEY production
  ```

## Authentication flows

### Signup and email verification

1. `/signup` validates name, email, password and confirmation in the browser and sends
   the request to Supabase Auth.
2. Supabase sends a confirmation email.
3. The link returns to `/auth/callback?next=/account`, where the one-time code is
   exchanged for a session **on the server**.
4. The account page shows whether the email is verified and can resend the
   verification email.

### Login and logout

- `/login` calls `signInWithPassword`, shows loading/error/success states, and handles
  unverified emails with a resend action.
- The `next` parameter is sanitized so it cannot become an open redirect.
- Logout is a Server Action: it calls Supabase `signOut()` and redirects home. The
  session cookie is cleared by `@supabase/ssr`.

### Forgot password and reset

1. `/forgot-password` calls `resetPasswordForEmail` and always shows the same generic
   confirmation, avoiding account enumeration.
2. The recovery link returns to `/auth/callback?next=/reset-password`.
3. `/reset-password` verifies the recovery session, updates the password and signs
   out other active sessions.

### Protected routes

- `/account` is protected in `src/proxy.ts` for a fast redirect.
- The page independently calls `getCurrentUser()`, which verifies the session with
  `supabase.auth.getUser()`. A forged or stale cookie does not pass.
- Guests are redirected to `/login?next=/account`.

### Guest access

- Guests may join meetings whose access mode is **open**.
- Guests cannot open `/account` or receive account privileges.
- Guests receive a random `guest_<uuid>` LiveKit identity, not a host identity.
- Guests cannot create meetings once Supabase is configured.
- If Supabase is not configured, the existing guest-only demo remains available and
  is labelled as such.

### Meeting ownership and access modes

At creation, the server writes `createdBy` and `accessMode` into LiveKit room
metadata. Participants cannot change room metadata, so a room id is never proof of
ownership.

| Access mode | Who can join |
| --- | --- |
| `open` | Anyone with the link, including guests |
| `authenticated` | A verified signed-in account |

The owner is always allowed into their own room. Meeting history is stored in
`public.meetings` and is readable only by its owner through RLS. The API and the
meeting page both run the same server-side access check; the token route repeats it
before minting a JWT.

### Waiting room, lock and host moderation

1. New meetings may enable the waiting room (on by default for authenticated
   meetings). The policy is written to LiveKit room metadata and `public.meetings`.
2. A non-owner join reaches `/api/token`. If the meeting is locked, the request is
   refused with `423 MEETING_LOCKED`. If the waiting room is on, the server creates a
   short-lived waiting request and returns `202` with a request id and a 256-bit
   secret. **No LiveKit token is minted yet.**
3. The browser polls `/api/waiting/status` with both values. Only the SHA-256 hash of
   the secret is stored, so a leaked request id alone cannot redeem a request. The
   response shows pending, admitted, rejected, locked, expired or ended.
4. The host’s People panel polls `/api/meetings/[room]/moderation` and can admit or
   reject requests. Every action re-verifies the Supabase session and the owner id
   written into room metadata.
5. When admitted, `/api/token` verifies the request again before minting a token,
   then marks the admission consumed. A used admission cannot be replayed, so a
   removed participant cannot reuse an old waiting tab to reconnect. Lock, host
   identity and waiting-room policy are always checked server-side; the client’s
   `isHost`, participant metadata and room code are never trusted.

Removing a participant calls LiveKit’s server-only remove API with token revocation
and updates the participant list through LiveKit events. A fresh join (including one
through the waiting room) needs a new token and, if enabled, a new host approval.
Locking a meeting affects new joins only; connected participants remain in the room.

## API routes

| Route | Method | Notes |
| --- | --- | --- |
| `/api/rooms` | `POST` | JSON only, same-origin, rate limited, Zod-validated. Requires an account when Supabase is configured. Records the meeting and waiting-room policy before creating the LiveKit room. Returns 503 when LiveKit or meeting storage is unconfigured. |
| `/api/token` | `POST` | JSON only, same-origin, rate limited, validates room + name, checks room existence, lock, access mode, ownership and waiting-room approval, then returns a room-scoped token. Returns `202` while a participant waits. |
| `/api/waiting/status` | `POST` | Checks one waiting request with its id and secret. Returns pending/admitted/rejected/locked/expired/ended plus connection state. No room media is available while waiting. |
| `/api/meetings/[room]/moderation` | `GET` / `POST` | Host-only. GET returns lock/waiting state and pending requests. POST locks, unlocks, admits, rejects or removes a participant. Re-verifies the Supabase session and trusted room owner on every call. |
| `/auth/callback` | `GET` | Exchanges the Supabase PKCE code / OTP, then redirects to a safe internal path. |

API responses use `Cache-Control: no-store`. Token responses include `accessMode`,
`isHost`, `isLocked` and `waitingRoomEnabled` so the client can render the server’s
decision; moderation routes independently re-check it.

## Security measures

### Implemented

- **Server-verified sessions** — `auth.getUser()` on every protected page and API
  request. A cookie alone is not authentication.
- **Protected routes** — optimistic proxy guard plus an independent server check.
- **Open-redirect protection** — post-auth `next` values must be internal paths.
- **Meeting ownership** — owner id comes from the server-written LiveKit metadata, not
  from the browser. Host actions require a verified Supabase user id that matches it.
  Knowing a room id does not make anyone a host.
- **Host-only moderation** — every admit/reject/remove/lock call re-verifies the
  Supabase session and trusted owner id. Client `isHost` flags and participant
  metadata are display-only and never used for authorization.
- **Server-enforced lock** — the token route checks live room metadata before minting
  any token. A client cannot unlock the room by editing a request or local state.
- **Waiting-room privacy** — request ids alone are useless; guests must present the
  256-bit secret whose SHA-256 hash is stored. Guests have no direct table access,
  and the RPCs only return the caller's own request status.
- **Access modes** — open vs. signed-in-only enforced server-side on the page and on
  every token request.
- **Guest separation** — guests get a random LiveKit identity and cannot access
  account pages, create meetings or perform host moderation when auth is configured.
- **Meeting history and control privacy** — queries are scoped to `owner_id` and
  protected by RLS.
- **Participant removal** — LiveKit removes the participant and revokes their current
  token timestamp; the UI updates from LiveKit participant events.
- **Server-only credentials** — LiveKit key/secret live in server-only modules.
  `DAILY_API_KEY` is reserved as a server-only secret and has no `NEXT_PUBLIC_`
  counterpart. No Supabase service-role key is used.
- **Short-lived, scoped LiveKit JWTs** — 2-hour TTL, `roomJoin` for one room,
  publish/subscribe/data only. No room-admin or room-create grants.
- **Server-side validation** — Zod schemas validate auth fields, meeting title, room
  name, display name, lengths and characters.
- **Same-origin guard** — JSON mutation routes reject mismatched `Origin` headers.
- **Basic rate limiting** — 8 meeting creations/min/IP, 30 token requests/min/IP,
  180 waiting-room checks/min/IP and 60 host actions/min/IP. Supabase applies its own
  limits to Auth requests.
- **Body/content checks** — JSON content type required, payload size cap, no-store
  headers.
- **Random room names** — `ssm-<slug>-<10 hex chars>` rather than guessable titles.
- **Secret hygiene** — `.env*` ignored except `.env.example`; no secrets committed.
- **Security headers** — `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`,
  `Referrer-Policy`, `Permissions-Policy` limited to self, COOP, HSTS.
- **Private route metadata** — meeting and account pages are `noindex, nofollow`.

### Not implemented / remaining risks

- **No live validation against Supabase in this environment.** The code path is
  implemented, but signup/login/verification/reset must be tested after credentials
  and the migration are supplied.
- **No service-role/admin API.** If you add one, keep it server-only and never expose
  it to the browser.
- **Rate limiting is in-memory** for the app APIs — per instance, resets on restart.
  Replace with Redis or a gateway policy before public launch.
- **No dedicated CSP yet** — Next.js hydration and LiveKit endpoints need a reviewed
  policy.
- **No E2EE, recording or transcription.**
- **Chat is ephemeral** — no storage, search, moderation or export.
- **Meeting history is a creation log** — LiveKit rooms still expire after 15 minutes
  empty. A history entry may link to a room that has already ended.
- **Host controls are per-room and owner-only.** There is no admin role, multi-host
  delegation or audit log beyond the stored lock/waiting flags.
- **Waiting requests are short-lived by design.** Expiry is enforced in the database;
  a request rejected or expired needs a fresh join attempt. Leaving the waiting
  screen does not withdraw the request server-side, so the host may still see it
  until it is decided or expires.
- **Waiting-room RPCs use the public anon key.** They are limited to 50 pending
  requests per meeting and expire after 30 minutes, but a determined caller can fill
  the queue. Add a per-IP gateway limit before exposing the waiting room publicly.
- **Email deliverability** depends on your Supabase SMTP configuration.
- **No automated browser/E2E tests** — verification is typecheck, lint, build and HTTP
  smoke tests.
- **No Vercel project config committed** — deployment uses Vercel’s Next.js defaults;
  configure environment variables as described in [Deploying to Vercel](#deploying-to-vercel).

## Manual verification

### Auth checklist (requires Supabase credentials + migration)

| # | Test | Expected result |
| --- | --- | --- |
| 1 | Open `/signup`, submit invalid fields | Inline validation; no request sent. |
| 2 | Sign up with a new email | Verification email sent; success state explains next step. |
| 3 | Open the verification link | `/auth/callback` exchanges the code and lands on `/account`. |
| 4 | Sign in with the verified account | Redirect to the safe `next` path; header shows Account/Sign out. |
| 5 | Sign in with a wrong password | Generic “email or password is incorrect” message. |
| 6 | Open `/account` while signed out | Redirect to `/login?next=/account`. |
| 7 | Sign out | Session cleared; protected page redirects again. |
| 8 | Request a password reset | Generic confirmation; email arrives. |
| 9 | Open the reset link and change the password | Password updated; other sessions signed out. |
| 10 | Sign in with the new password | Success. |
| 11 | Create a meeting while signed in | Meeting is created and appears in `/account`. |
| 12 | Open another user’s `/account` data | Not visible; RLS and owner filters prevent access. |
| 13 | Join an open meeting as a guest | Pre-join and token work; identity is `guest_*`. |
| 14 | Join a signed-in-only meeting as a guest | Server shows “Sign in to join this meeting”; no token is issued. |

### Host-control checklist (requires Supabase + LiveKit + two browsers)

| # | Test | Expected result |
| --- | --- | --- |
| 1 | Create a meeting with the waiting room **on**, signed in as its owner. | Room is created; the pre-join screen says the host must admit participants. |
| 2 | Join from browser B (guest or another account) with a different name. | B sees the waiting room; no camera, mic or LiveKit connection is established. |
| 3 | Open the People panel in browser A. | B appears under “Waiting room”. A sees a Host badge and lock control. |
| 4 | Reject B. | B sees “The host didn’t let you in”; no token is issued. |
| 5 | Join again from B and admit it from A. | B moves to “You’re in. Connecting…”, receives a token and joins automatically. |
| 6 | Remove B from A’s People panel, confirm the dialog. | B is disconnected, its participant card disappears from A, and the same token cannot reconnect. |
| 7 | Lock the meeting from A while B is connected. | B stays connected; the locked banner shows for A. A fresh browser C cannot join (page shows locked, token route returns 423). |
| 8 | Unlock from A and join from C. | C can join (through the waiting room if enabled). |
| 9 | Sign in as a different account and call `/api/meetings/<room>/moderation` manually. | `403 HOST_REQUIRED`; no lock/admit/remove is applied. |
| 10 | Call `/api/token` for a locked room without a session, and with a forged `isHost` field. | `423 MEETING_LOCKED`; the forged field is ignored. |

### Media checklist (requires LiveKit credentials + two browsers)

1. Create a meeting in browser A.
2. Join from browser B with a different name.
3. Verify camera, microphone, participant grid, mic/camera toggles, screen sharing
   (entire screen, window and tab choices, cancel the native picker once, then stop
   sharing), chat, reconnect behavior, duration timer and leave/rejoin.
4. Confirm the People panel shows both participants and the invite link works.
5. Repeat the meeting with the waiting room on and the meeting locked to confirm the
   host-control behavior above.

> Do not treat typecheck/lint/build as proof that real auth or media works. Those
> commands validate the code, not the external services.

## Design notes

- Charcoal (`#0e100d`) and cream (`#fbf7ee`) palette with brass and sage accents.
- Fraunces display serif for headings, Inter for UI (local font packages, no runtime
  font fetch).
- Landing page: editorial hero, functional lobby card, features, how-it-works,
  security transparency panel and conditional LiveKit/Supabase setup guides.
- Auth pages reuse the same card, border, shadow and typography language as the
  lobby.
- Meeting surface: dark focus-first canvas, floating glass control bar, collapsible
  people/chat sidebar, mobile drawers with safe-area padding.
- Accessibility: skip link, focus-visible rings, labelled controls, `aria-pressed` on
  media toggles, `role="switch"` on device rows, live regions for chat/status,
  reduced motion support.

## Verification results

Recorded in this repository’s build environment (credentials are read from
`.env.local`, but no end-to-end browser auth/media test was performed):

| Command / test | Result |
| --- | --- |
| `npx tsc --noEmit` | Pass |
| `npm run lint` | Pass (0 warnings/errors) |
| `npm run build` | Pass — Next.js 16.5.0 (Turbopack); all routes built, proxy detected |
| Real Supabase auth | **Not tested** — requires credentials + migration |
| Real LiveKit media | **Not tested** — LiveKit configured, but no two-participant media test was run |

## Roadmap

- Persistent chat with retention policy and optional recording
- Distributed rate limiting + reviewed CSP
- Device selector (camera/mic/speaker) and audio level meter
- E2EE, captions/transcription and accessibility audit
- Automated Playwright tests and CI

## Contributing

Issues and pull requests are welcome. Please do not commit real credentials, `.env`
files, build output or dependency directories. Keep server secrets in server-only
modules and validate all new mutation inputs with Zod. Do not apply database
migrations automatically from the app.

## License

[MIT](./LICENSE) © 2026 Prasad Shinde

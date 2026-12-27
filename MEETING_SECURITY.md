# Meeting security rollout checkpoint

These deployment requirements supersede the meeting setup and security notes
in the existing README, example environment file and setup screen. No database
or provider changes are applied automatically.

## Before enabling traffic

1. Use a separate staging project first. Back up the database and drain old
   rooms. Stop the old application, including preview deployments using the same
   backend. Its RPCs and row permissions are incompatible with this release.
   Invalidate old LiveKit signing credentials or wait out previously issued and
   provider-refreshed tokens before reopening traffic. Use an isolated LiveKit
   project for each trust boundary.
2. Apply `supabase/migrations/20261226000000_meeting_security.sql` once after
   the four existing migrations, as the schema owner. It requires the standard
   Supabase roles, including `service_role` with RLS bypass. Refresh PostgREST's
   schema cache if needed. It removes five old RPCs, revokes direct writes,
   cancels all old waiting requests and drops their duplicate owner and room
   columns. Owner history remains readable. Old meetings lack a verified
   LiveKit SID and cannot accept new joins. Create new rooms and invitations.
   To roll back the schema, use the pre-change backup in isolation; keep
   vulnerable clients and RPCs offline.
3. Configure `NEXT_PUBLIC_SITE_URL` as the canonical HTTPS origin, and
   `NEXT_PUBLIC_SUPABASE_URL` as the HTTPS Supabase origin. Set
   `NEXT_PUBLIC_SUPABASE_ANON_KEY` to its publishable key or legacy anon JWT.
   Rebuild after changing public values. Allowlist the canonical auth callback.
   Production guest token requests check `/auth/v1/settings` with the public
   key; confirm the gateway returns a boolean `disable_signup`.
4. Set **server-only** `SUPABASE_SECRET_KEY` to a dedicated project secret key
   (`sb_secret_` format). It has broad service-role access. Use the same secret
   on every replica, restrict who can read it, and keep it out of public
   variables, browser code, logs, previews and client-supplied headers. Keep
   Auth sessions and history on the public-key client. Never expose another
   RPC or view that can write these tables. Audit any custom grants, views,
   Realtime publications, backups and request-body logging separately.
   Key rotation invalidates signed guest cookies and changes rate-limit
   bucket identifiers; drain active guest sessions before planned rotation.
5. Use `LIVEKIT_URL` with WSS/HTTPS and no credentials, query or fragment.
   Keep `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` server-only; production
   requires a secret of at least 32 characters. Check the provider's token
   revocation, permission refresh, room auto-creation and reconnect behavior.
   Disable implicit room creation where supported. Synchronize clocks.
6. On Vercel verify `VERCEL=1` and a single platform-overwritten
   `x-vercel-forwarded-for` address. Else isolate the application origin,
   strip incoming forwarding headers, overwrite `x-real-ip` with the verified
   client IP at the trusted proxy, then set `MEET_TRUST_PROXY=true`. Missing
   or ambiguous trusted IPs block production requests. Require HTTPS, preserve
   the browser Origin header, disable caching of personalized routes and
   apply edge limits for distributed abuse and upstream Auth traffic.
7. Smoke-test creation, invite resolution, authenticated and guest rooms,
   approval/rejection, participant disconnect/reconnect, lock, remove and
   microphone controls with separate staging browsers. Run the database
   tests in CI as a non-root user with `psql`, PostgreSQL server binaries
   and pgcrypto. `npm test` runs the server suite and detects PostgreSQL via
   `pg_config` or `TEST_PG_BIN` (the directory containing `initdb` and
   `pg_ctl`). `npm run test:db` requires those binaries. Tests create a
   disposable private Unix-socket cluster and ignore database connection
   variables. They never apply SQL to an existing cluster.

## Policy and limits

- A verified account creates rooms and owns host actions. Explicit open
  meetings allow guests. Local guest-only demos require `next dev`,
  `MEET_LOCAL_DEMO=true` and both public Supabase settings absent. Demo mode
  lacks durable enforcement and must stay off public networks.
- PostgreSQL enforces fixed 60-second buckets per IPv4 or IPv6 /64. Limits:
  8 creates, 30 join attempts, 30 short-code lookups shared by page and API,
  90 room page loads, 180 waiting polls, 240 host reads and 60 host writes.
  Shared networks can hit limits together. Monitor throttling, stale pending
  creations and storage growth; schedule retention of expired request and
  participant records according to privacy policy after rooms have ended.
- A room has 50 pending requests maximum, one per identity. Pending requests
  last 30 minutes. Decisions expire after two minutes or at the original
  deadline, whichever comes first. Admission consumption and seat reservation
  share a transaction. A failure after consumption needs fresh approval.
- The 25 places include one for the host. Connected identities, approvals
  and 90-second join reservations are counted together. A departed user may
  briefly occupy a place. LiveKit enforces the final connection cap.
- The app issues 60-second room-scoped JWTs. Lock blocks new app grants.
  Existing sessions, previously released bearer tokens, provider-generated
  refresh tokens and live participant snapshots remain subject to LiveKit's
  behavior. Removal requests revocation and denies fresh joins for that
  identity. Mute controls the microphone source; screen sharing remains
  available. Reconnect uses the SDK's existing session handling.
- Guest identity depends on a 30-day HttpOnly browser cookie. Clearing it,
  changing browsers or using another account creates a different identity.
  Choose authenticated rooms with approval when identity matters.
- PostgreSQL and LiveKit cannot commit together. Restrictive controls persist
  before provider calls; permission restoration completes after provider
  success. A timeout can leave a live session out of sync. Check the live
  state and retry failed actions after the 60-second operation lease. An
  interrupted creation may leave an inactive row or empty provider room.

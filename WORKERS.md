# SkillSwaps Meet on workers.dev

Read [MEETING_SECURITY.md](MEETING_SECURITY.md) first. It takes precedence over the legacy setup examples. The normal Next.js dev and production commands and the Vercel branch guard stay in place. Use a separate staging backend for Workers.

## Runtime

[Cloudflare's Next.js guide](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/) also supports [OpenNext](https://opennext.js.org/cloudflare). This adapter keeps the installed Next.js compiler, App Router, server rendering, route handlers and proxy. The output is a Worker with static assets and a self binding. No Pages export, database driver, extra storage binding or media relay is needed. PostgreSQL is reached through Supabase HTTPS RPCs. Browsers connect directly to LiveKit.

OpenNext warns that Node middleware support is **experimental**. Test the account proxy, cookie refresh and redirects after every adapter or Next upgrade. Keep server checks on individual routes. The [compatibility flags](https://developers.cloudflare.com/workers/configuration/compatibility-flags/) provide Node APIs, public fetch behavior and support for the server client's `redirect: "error"` at the pinned date. Do not remove the redirect restriction.

On direct workers.dev ingress, `MEET_CLOUDFLARE=true` selects the platform's [CF-Connecting-IP](https://developers.cloudflare.com/fundamentals/reference/http-headers/) for network buckets. Leave it unset elsewhere. Do not enable VERCEL, MEET_TRUST_PROXY or MEET_LOCAL_DEMO on Workers. Do not put an untrusted forwarding Worker in front of this endpoint. Check the platform replaces a supplied IP and that missing or invalid addresses fail closed. Preserve Origin and bypass caching on personalized paths and APIs.

## Reproduce locally

Use the Node version in .nvmrc and a non-root account with psql, pgcrypto and PostgreSQL server binaries. Set TEST_PG_BIN to the directory containing initdb and pg_ctl if pg_config cannot find them.

```sh
nvm use
npm ci
npm test
npm run test:db
npm run build
npm run typecheck
npm run lint
npm run workers:check
```

Use a clean checkout or isolated public configuration for the regular Next build. The database suites create disposable socket-only clusters and run the repository SQL there. The required database command fails if the binaries are missing. The Workers check builds with reserved .invalid origins, bundles with Wrangler dry-run, then executes the bundle in local workerd via Miniflare. It intercepts outbound fetches, simulates Auth, PostgREST and LiveKit, runs the real PostgreSQL functions and verifies the issued token with the SDK. No cloud account is needed. **Never deploy this check artifact.** Rebuild with the intended public inputs.

For regular development use `npm run dev`. For a local Worker rendering check, run `npm run workers:build` then `npm run workers:preview`. Wrangler can read server bindings from an ignored .dev.vars copied from .dev.vars.example. Use isolated test values only. Production Origin checks deliberately block loopback POSTs against a different canonical HTTPS origin. Use the runtime suite for those flows.

## Staging and release gates

1. After authorization, reserve an isolated Worker and identify its account subdomain. In wrangler.jsonc set both name and the WORKER_SELF_REFERENCE service to the same unique staging name. Keep preview URLs disabled. Use exactly `https://<worker>.<subdomain>.workers.dev` as the canonical origin.
2. Prepare separate Supabase and LiveKit staging projects. Follow MEETING_SECURITY.md for backup, draining, old deployments and signing keys. Check migration history first. As schema owner, apply only missing migrations in filename order, ending with 20261226000000_meeting_security.sql once. Check grants, schema cache and deny policies. Confirm /auth/v1/settings returns a boolean disable_signup with the public key. Set the Auth site URL and allowlist the exact origin plus /auth/callback.
3. Copy .env.workers.example to .env.workers. Set NEXT_PUBLIC_SITE_URL, NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (publishable or legacy anon only). Clear conflicting exported variables first. Rebuild on any change. The build wrapper uses a temporary source and dependency copy to exclude .env.local and other dotenv files from the adapter bundle. Allow free disk for a second node_modules tree. Never run a raw adapter build with private dotenv files.
4. Run `npm run workers:build && npm run workers:bundle`. Check the intended account and Worker name, assets, bindings, bundle size and public origins. Inspect client output and the Worker for embedded private values without printing them. The bundle step is a dry run.
5. Only with staging authorization, authenticate Wrangler to the intended account. On an isolated, inactive staging Worker provision the following secrets interactively, or use the dashboard. Secret changes can create deployments. Never pass values in command arguments. Use a dedicated sb_secret_ key, a WSS URL and a LiveKit secret at least 32 characters long.

   ```sh
   WRANGLER_LOAD_DOT_ENV=false npx wrangler secret put SUPABASE_SECRET_KEY
   WRANGLER_LOAD_DOT_ENV=false npx wrangler secret put LIVEKIT_URL
   WRANGLER_LOAD_DOT_ENV=false npx wrangler secret put LIVEKIT_API_KEY
   WRANGLER_LOAD_DOT_ENV=false npx wrangler secret put LIVEKIT_API_SECRET
   WRANGLER_LOAD_DOT_ENV=false npx wrangler deploy
   ```

6. On the isolated HTTPS URL use two browser profiles. Verify real sign-in, callback, refresh, logout and protected redirects. Create a fresh room, resolve both invite formats, test guest cookies, authenticated-only entry, approval, denial, replay, expiry, capacity and lock. Check microphone controls, mute-all across batches, removal, camera, audio, screen sharing, chat and reconnect. Verify no room-admin grant, no cached personal responses and no credentials in assets or logs. Check throttling and unavailable-service failures. Confirm provider revocation and auto-creation settings.
7. Measure CPU, startup, memory, requests and subrequests at staging load before authorizing production. Rebuild for the production origin and isolated production projects only after separate approval. Repeat the security rollout and smoke checks. On failure stop traffic and use a compatible known-good version. Follow the isolated backup procedure for schema rollback. Never reactivate incompatible old clients.

## Free plan budget

[Workers limits](https://developers.cloudflare.com/workers/platform/limits/) include 100,000 requests per day, 10 ms CPU per invocation, 128 MB memory, 1 second startup, 64 MiB uncompressed code, 50 subrequests and six simultaneous outbound connections per invocation. Mute-all rechecks ownership and active identities in groups of five on Workers. Polling across many waiting guests and hosts can consume the daily budget and shared networks can reach PostgreSQL limits sooner. A local dry run cannot prove edge CPU or startup compliance. Stop rollout if the free limits are exceeded. Supabase usage, email delivery and LiveKit media minutes and egress have independent quotas and possible fees.

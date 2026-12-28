# SkillMeet Stream staging

Use a dedicated Stream application with authentication and permissions enabled. The server checks the private call type and requires its restricted member grants before issuing credentials. The existing internal identifiers `skillswapsprivate` and `skillswaps_participant` are provider configuration. Keep them stable. The application uses unique per-admission Stream user IDs and 60-second user tokens. It creates membership on the server after the database reservation. It only refreshes a session matching the verified account or signed guest, current room, connected roster and active database record. A disconnected or locked-out guest may need fresh approval. Removal blocks the active provider user and removes membership. Chat uses ephemeral Stream custom events.

## Local two-browser check

Use Node from .nvmrc and the PostgreSQL prerequisites in MEETING_SECURITY.md. Set NEXT_PUBLIC_STREAM_API_KEY and server-only STREAM_API_SECRET in ignored .env.local. The staging harness replaces Supabase with test fixtures and a disposable Unix-socket cluster. No SQL is applied to a configured Supabase URL. This harness uses real Stream resources and can consume provider quota. Use synthetic display names. Keep both ports on loopback.

```sh
node --env-file=.env.local scripts/stream-local.mjs
```

1. Open http://localhost:3103/host in one browser profile. This sets a local test login and redirects to the host form. Create an open meeting with approval enabled, then join and open Participants.
2. In another browser profile open http://localhost:3102/ and enter the host's meeting link or code. Request admission. Confirm that the guest receives no media before approval.
3. Admit the guest. Check both cameras and microphones, chat, screen sharing, host mute and consent-based unmute. Interrupt the connection briefly and check media after recovery. Test lock, removal and denial on retry.
4. Stop the harness with Ctrl+C. Local history is temporary. Stream may retain test users and call records. The harness cannot verify live Supabase Auth or production grants.

The optional scripts/stream-access-check.mjs uses real Stream test users and a temporary call to check direct join, self-enrollment, privilege escalation and removal. The separate scripts/stream-setup.mjs can create missing provider resources. Neither script runs as part of a build or local startup.

## Release gates

Follow MEETING_SECURITY.md for the database rollout. The existing livekit_sid column stores a provider-prefixed call ID and creation time for Stream. Existing LiveKit rooms require the LiveKit backend. Use MEET_VIDEO_PROVIDER=livekit at runtime for rollback with the retained credentials and a compatible schema. Keep Daily credentials private. No Daily adapter is activated.

For Workers follow WORKERS.md, using NEXT_PUBLIC_STREAM_API_KEY at build time and STREAM_API_SECRET as a runtime secret alongside SUPABASE_SECRET_KEY. The smoke build is only for local tests. Rebuild for each target. Never deploy the local test harness. Verify provider grants, real Supabase login, callback, service-role RPC access, denied browser writes, 25-seat capacity and long reconnects on isolated staging before any production rollout.

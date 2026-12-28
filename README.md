# SkillMeet

**SkillMeet** (formerly SkillSwaps Meet) is a browser-based video meeting platform for learning and collaboration.

[**Open the live beta →**](https://skillmeet.prasadcshinde1912.workers.dev/)

## Current status

The hosted beta uses **Stream Video**, **Supabase Auth and PostgreSQL**, **Next.js / React / TypeScript**, and **Cloudflare Workers**. Existing-account sign-in and real meeting creation/joining have been tested by the project owner. Public email verification, Google sign-in, camera switching on physical phones and additional production flows are still being verified. This is a beta, not a completed production release.

## Which branch should I use?

| Branch | Status |
| --- | --- |
| [Current development: security/meet-hardening-dec26](https://github.com/prasadcshinde1912/skill-meet/tree/security/meet-hardening-dec26) | Security hardening, Stream Video integration and the Cloudflare Workers build. Start here for current source and setup guidance. |
| `main` (this branch) | Historical LiveKit / Vercel implementation. The old Vercel deployment is paused. This branch does **not** contain the current beta implementation and should not be deployed with the migrated production database. |

The deployed beta may contain newer changes still being tested locally. The current development branch has its own setup documentation, [security rollout notes](https://github.com/prasadcshinde1912/skill-meet/blob/security/meet-hardening-dec26/MEETING_SECURITY.md), and [Stream staging guide](https://github.com/prasadcshinde1912/skill-meet/blob/security/meet-hardening-dec26/STREAM_STAGING.md).

The [legacy setup documentation](https://github.com/prasadcshinde1912/skill-meet/blob/8c24f2cdfc96aa95ea12a74213e2e8af2d35ae5e/README.md) remains available for historical reference only. Never copy production credentials into GitHub.

## License

[MIT](LICENSE)

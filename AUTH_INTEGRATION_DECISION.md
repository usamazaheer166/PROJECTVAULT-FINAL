# Auth Integration Decision (Phase 2)

## Problem (from Phase 1, conflict C-3)
Two session layers existed:
1. **Auth module** — `lib/supabase/{server,client,admin,env,proxy-session}.js` + `proxy.js` + `lib/auth/*`: `@supabase/ssr` cookie sessions; used by pages, layouts, Server Actions.
2. **Backend module** — `lib/server/auth.js` + `lib/server/supabase.js`: Bearer token in `Authorization` header with a private `@supabase/ssr` cookie reader as fallback, its own `createUserClient`/`createServiceClient`, and a `setAuthAdapter` hook.

The backend's own comments said "Cloud 2's cookie setup is expected to be compatible", i.e. it was written to be replaced. Both versions of `@supabase/ssr` also differed (0.5.2 vs 0.10.3).

## Decision
**One session system: the auth module's cookie session (`lib/supabase/server.js`, `@supabase/ssr ^0.10.3`).** API Route Handlers authenticate exactly like Server Components and Server Actions.

| Concern | Final design |
|---|---|
| Session source for pages, actions **and API routes** | Supabase cookie session via `createClient()` from `lib/supabase/server.js` |
| Verification | `supabase.auth.getUser()` (round-trip to Supabase Auth, not a local JWT decode) |
| Role / status | read from `profiles` through the user's own client (RLS applies); only `account_status = 'active'` and a known role are admitted (`buildContext`) |
| Client trust | role, user id, status in body/query/headers are never read |
| Data access | cookie-session client acting as the user → RLS stays authoritative; service layer pre-checks are defence in depth |
| Service role | only `lib/supabase/admin.js` (`import "server-only"`): registration provisioning, admin invites (auth module) and the cron route. The browser bundle cannot import it |
| Cron | `/api/cron/deadlines` stays unauthenticated-by-session; it requires `CRON_SECRET` (timing-safe compare), then calls the service-role-only deadline RPCs |
| Browser → API | same-origin `fetch` with `credentials: "include"`; no token is read, stored or sent from browser JavaScript |

## What changed
| File | Change |
|---|---|
| `lib/server/auth.js` | `defaultAuthenticate` now uses `lib/supabase/server.js` + `getUser()` + profile lookup. Bearer parsing and the private cookie reader removed. `buildContext`, `requireRole`, `getAuthContext` unchanged |
| `lib/server/supabase.js` | **deleted** (duplicate client factory) |
| `lib/services/cron.service.js` | service client now from `lib/supabase/admin.js` (`createAdminClient`), imported lazily only on the production path |
| `lib/api-client/client.js` | removed `setAccessTokenProvider` / `Authorization` header; cookies only |

`setAuthAdapter` was **kept**: it exists in the backend source and is the seam its 106 unit tests use to inject fake contexts. It is no longer an integration mechanism and nothing in production code calls it.

## Why not the alternatives
- *Keep the Bearer path*: needs the browser to hold an access token in JavaScript (XSS exposure, two refresh mechanisms), and would duplicate session logic.
- *Adapter layering*: the adapter only existed to bridge an unknown auth implementation; with the real one known, an indirection adds nothing.

## Verified in this phase (no real Supabase)
- 106 backend tests and 28 auth tests pass after the change.
- Production server: `/api/users/me`, `/api/projects`, `/api/dashboard/admin` → **401 `UNAUTHENTICATED`** without a session; dashboards → **307 to `/login?next=…`** with `Cache-Control: no-store`; cron with a wrong secret → 401.
- Static audit S02 (service role only in `server-only` modules) passes.

## NOT verified (needs a real Supabase project)
Cookie refresh/rotation, `getUser()` success path from API routes, profile lookup under RLS, suspended-account rejection end to end, and the proxy's behaviour with a live session. These are Phase 3/4 test items.

## Known limitations carried forward
- API rate limiting (`lib/server/rate-limit.js`) is per-instance memory; on serverless it is best-effort only.
- Route Handlers add no CSRF token. Whether `SameSite` cookie defaults plus JSON bodies are sufficient has **not** been verified; it must be tested with a real session (Phase 4 security pass).

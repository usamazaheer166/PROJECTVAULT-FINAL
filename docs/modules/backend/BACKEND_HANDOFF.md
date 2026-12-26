# ProjectVault — Backend Handoff (Cloud 3)

## What exists
A complete REST API inside the Next.js App Router: **52 route files, 76 handlers** (`API_ENDPOINTS_REFERENCE.md`), thin handlers over services that call Supabase **as the signed-in user** so RLS stays authoritative. 106 mocked tests pass. The frontend components are untouched.

```
app/api/**/route.js          Route Handlers (thin)
lib/server/                  route.js (wrapper) · auth.js (ADAPTER) · supabase.js · errors.js · responses.js
                             validation.js · pagination.js · rate-limit.js · audit.js · constants.js (DB enums/buckets/rubric)
lib/services/                users · reference · projects · teams · assignments · milestones · submissions
                             documents · feedback · evaluations · notifications · dashboard · cron
lib/validations/             body schemas + query-filter parsers per domain
lib/api-client/client.js     browser fetch wrapper (unused until integration)
tests/                       node:test suites + fake Supabase
vercel.json                  daily cron → /api/cron/deadlines
supabase/, DATABASE_*.md     Cloud 1's package, copied UNMODIFIED
```
Separation: handlers → services (rules + DB access) → validations; authorization = `route({roles})` + service pre-checks + RLS; errors = one mapper.

## Authentication integration boundary (Cloud 2)
Only `lib/server/auth.js` knows how a request is authenticated. Contract:
`getAuthContext(request) → { user:{id,email}, profile:{id,full_name,email,role,department_id,account_status}, role, supabase }` where `supabase` is a client acting with the **user's JWT**. Helpers: `requireRole(ctx, roles)`, `buildContext()` (rejects non-`active` accounts and unknown roles). Integrate by either keeping the default (Bearer token verified with `auth.getUser`, cookie-session fallback via `@supabase/ssr`) or calling `setAuthAdapter(cloud2Fn)` at startup/replacing `defaultAuthenticate`.
Assumptions: Cloud 2 uses Supabase Auth with standard SSR cookies; `profiles` rows exist for every auth user (DB trigger); role values are `admin|worker|user`. No login/register/logout/reset endpoints were built. No client-supplied identity is trusted.

## Deviations and decisions worth knowing
* **Field names:** responses use DB column names (snake_case); requests use camelCase. A mapper is needed in the frontend adapter (`FRONTEND_API_MAPPING.md` §C).
* **Evaluations are immutable:** `PATCH` creates a new revision; release again afterwards. Rubric breakdown is not persisted (schema gap).
* **Feedback is append-only:** `PATCH` inserts a superseding row (201).
* **Milestone submit** = creating a `milestone` submission; DB flips the milestone.
* **Notifications** are never created by the API (DB triggers do it) → no duplicates.
* **Large files** use signed uploads because of Vercel's ~4.5 MB body limit; the spec's `POST /documents/upload` works for ≤4 MB.
* **Project proposal file** is uploaded separately after the draft exists (not multipart on `POST /projects`).
* **No team-size cap** unless `TEAM_MAX_MEMBERS` is set (the UI says 4; the DB defines none).
* Not implemented (documented as planned): contact form, admin "add supervisor", activity feed.

## Final report

**A. APIs implemented** — users (me, list, get, admin update), departments, academic sessions, projects (CRUD, submit, review/approve/reject/request-revision, status, revisions, progress, final-marks), teams (CRUD-ish, members, claim/transfer leadership), supervisor assignments, milestones, submissions (+review/revision/history), documents (multipart upload, signed-upload, register, list, get, download, delete), feedback, evaluations (+release), notifications, dashboards (student/supervisor/admin), cron deadlines.

**B. Files created** — `app/api/**` (52), `lib/server/*` (10), `lib/services/*` (14), `lib/validations/*` (6), `lib/api-client/client.js`, `tests/*` (5), `vercel.json`, nine documentation files, `.env.example` (rewritten), plus Cloud 1's `supabase/` and `DATABASE_*.md` copied as-is.

**C. Files modified** — `package.json` (type: module, deps, scripts, engines), `.env.example`. `package-lock.json` is now out of date.

**D. Tables used** — see `API_DATABASE_DEPENDENCIES.md`.

**E. Auth assumptions** — see above.

**F. Security measures** — `API_SECURITY_REPORT.md`.

**G. Tests executed** — 106 mocked tests (`npm test`). **H. Passed** — 106. **I. Failed** — 0 (one real bug found and fixed along the way).

**J. Not executed** — real-database/RLS tests, `npm install`, `npm run lint`, `npm run build`, dev server, Vercel deploy, uploads > 4 MB, cookie-session path, frontend integration (details in `API_TEST_REPORT.md`).

**K. Known limitations** — per-instance rate limiting; non-atomic multi-step operations (retry/warning strategies documented); no malware scanning; API unverified against a live Supabase; embedded-select FK names assumed; frontend ↔ API shape mapping still to be done; schema gaps listed in `API_DATABASE_DEPENDENCIES.md`.

**L. Cloud 2 requirements** — supply/confirm the session-token source; ensure a `profiles` row exists per user and role changes go through the admin RPCs; provide an unauthenticated department list for the register form; implement supervisor-account creation (Auth admin API) and login/registration rate limits; frontend guards.

**M. Cloud 1 requirements** — consider the RPCs/columns in `API_DATABASE_DEPENDENCIES.md` (#1–#12, #15); confirm FK constraint names; keep the RPC signatures listed there stable.

**N. Final merger instructions**
1. `npm install`; set env vars (`BACKEND_SETUP.md`); apply migrations.
2. `npm run lint && npm run build && npm test`; fix anything the sandbox could not check.
3. Connect `lib/server/auth.js` to Cloud 2 (or confirm the default works with Cloud 2's sessions).
4. Run a real-database pass per `BACKEND_SETUP.md` §3; verify the embed FK names.
5. Wire the frontend per `FRONTEND_API_MAPPING.md` (call `setAccessTokenProvider`, replace `lib/data.js`, remove `demoAction` sites, map field names).
6. Set `CRON_SECRET` and deploy to Vercel.

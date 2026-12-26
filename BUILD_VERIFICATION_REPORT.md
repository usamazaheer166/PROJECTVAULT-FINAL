# Build Verification Report (Phase 2)

Environment: Linux sandbox, Node 22, npm 10, registry access available. **No real Supabase project.** Build/test runs used the placeholder values `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399`, `…ANON_KEY=anon-test-key`, `SUPABASE_SERVICE_ROLE_KEY=service-role-test-key`, `CRON_SECRET=test-cron-secret` — nothing listens on that address.

Every line below is an observed result from this session.

| Step | Command | Result |
|---|---|---|
| Lockfile | `npm install --package-lock-only` | generated fresh |
| Clean install | `npm ci` | **success**, 464 packages (peer warnings only) |
| Lint | `npm run lint` | **0 errors, 0 warnings** (re-run after the last code change) |
| Auth unit tests | `npm run test:auth` | **28 / 28 pass** |
| Backend unit tests | `npm run test:backend` | **106 / 106 pass** (fake Supabase) |
| QA unit + component | `vitest qa/unit qa/components` | **94 / 94 pass** (8 files) |
| QA static audit | `node qa/security/static-audit.mjs` | **14 / 14 pass** |
| QA contract | `vitest qa/contract` | **6 pass, 5 FAIL** — genuine open gaps, see below |
| DB SQL suite (PGlite) | `node supabase/tests/runner/run.mjs` | **37 migrations applied; 461 assertions, 0 failures**; seeds idempotent |
| QA DB probes (PGlite) | `node qa/db/run-extra.mjs` | **21 / 21 pass** |
| Production build | `npm run build` | **success**; 51 static pages generated; all page, API and proxy routes compiled |
| Live smoke (`next start`) | curl | see below |

Mock-layer caveat: auth/backend tests use fake clients; the PGlite suites use a mock `auth`/`storage` schema. **None of these proves behaviour on real Supabase.**

## Live smoke test (production server, no Supabase reachable)
- Public routes `/ /about /features /how-it-works /contact /login /register /forgot-password` → 200.
- `/student|supervisor|admin/dashboard`, `/admin/users` without a session → **307** to `/login?next=…`, `cache-control: no-store`.
- `/api/users/me`, `/api/projects`, `/api/dashboard/admin` without a session → **401 `UNAUTHENTICATED`**.
- `/api/cron/deadlines` with a wrong secret → 401; with the right secret → 500 (service role cannot reach the nonexistent Supabase — expected here, **cron success path not verified**).
- Headers present: CSP, `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, HSTS. `X-Powered-By` absent.
- `/register` returns 200 but its department list is empty because the service-role lookup cannot run without Supabase.

## Not run
Browser/e2e (Playwright), `qa:smoke` (its expectations pre-date auth: it asserts dashboards are open), real-device/visual checks, Lighthouse, Vercel deployment, anything needing real Supabase (login, registration, RLS through the API, uploads, signed URLs, cron success).

## Remaining failures (honest list)
`qa:contract` — 5 tests, all **real**:
1. UI project statuses `pending`, `changes_requested` have no DB equivalent (BUG-001).
2. UI submission status `accepted` ≠ DB `approved` (BUG-002).
3. UI feedback types `revision`, `comment` ≠ `revision_request`, `general` (BUG-003).
4. UI user status `inactive` ≠ DB `active/pending/suspended/deactivated` (BUG-004).
5. UI evaluation `draft` state: DB `evaluations` has no draft status (immutable; `released_to_students` is the closest).
Items 1–4 are resolved by the mapping adapter planned for Phase 3, and the test must be updated to test the adapter. Item 5 needs a product decision. They are left failing on purpose.

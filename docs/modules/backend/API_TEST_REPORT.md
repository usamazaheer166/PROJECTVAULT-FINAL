# API Test Report

## What was run
`npm test` → `node --test tests/*.test.js` (Node's built-in runner; no new dev dependencies). Node v22. **106 tests, 106 passed, 0 failed, ~0.6 s.**

| File | Tests | Scope |
|---|---|---|
| `tests/foundation.test.js` | 25 | validation, pagination, DB-error mapping, envelopes, auth-context rules, route wrapper (401/403/422/400/200), rate limiter |
| `tests/domain.test.js` | 43 | projects, teams, assignments, users, milestones, submissions, feedback, evaluations, notifications services |
| `tests/documents.test.js` | 14 | filename sanitising, MIME/extension/size/magic-byte validation, upload, signed-upload flow, registration, download, delete, orphan cleanup |
| `tests/routes.test.js` | 24 | loads all 52 route files; 401 on every protected handler; role matrix; HTTP-level validation; success paths; dashboards; cron |

## IMPORTANT: these are MOCKED tests
Supabase is replaced by `tests/helpers/fake-supabase.js` (chainable query-builder fake + storage fake). They prove the API layer's logic: what it queries, which filters/values it sends, which errors it raises, how it maps responses. They **do not** prove that Postgres RLS, triggers, RPCs or Storage policies behave as assumed. No real Supabase credentials were available, and the sandbox had no network.

## Coverage against the requested list
Successful GET/POST/PATCH ✔ · invalid bodies ✔ · missing required fields ✔ · unauthenticated ✔ · wrong role ✔ · cross-user access (notification scoping, own-row-only profile update, author-only feedback correction, evaluator-only revision) ✔ at API level · invalid UUIDs ✔ · missing resources (404) ✔ · duplicates (409) ✔ · invalid status transitions ✔ · pagination/sort/search/filter ✔ · file-upload validation ✔ · unauthorized download (404/403) ✔ · database errors ✔ · notification access ✔ · dashboard permissions ✔ · rate limit ✔ · cron secret ✔.

## Not executed
* Tests against a real Supabase project (RLS, triggers, storage policies, RPCs, PostgREST embeds). The existing DB package ships its own SQL test runner (`supabase/tests/runner`); it was not run here.
* `npm install`, `npm run lint`, `npm run build`, `next dev` — **no network access in the build sandbox**, so `@supabase/supabase-js` / `@supabase/ssr` were never installed and the Next.js build was not run. Route files use only relative imports and standard `Request`/`Response`, and all 52 were import-tested under Node, but a Next build is still required.
* Load/performance tests; Vercel deployment; real file uploads > 4 MB; the cookie-session fallback of the auth adapter; `createServiceClient`.
* Frontend integration (no component was changed).

## Bug found by the tests
Validator `nullable` flag collision (fixed; see `API_SECURITY_REPORT.md`).

# ProjectVault — CLOUD5_INTEGRATION_TEST_GUIDE.md

For Cloud 5 (integration). Read BUG_REPORT.md and SECURITY_AUDIT_REPORT.md first. Everything here is based on files actually delivered: the Cloud 1 frontend, the database package (`supabase/` + DATABASE_*.md), FRONTEND_HANDOFF, TESTING_REPORT, GEMINI.md. **Auth (Cloud 2/auth) and API (Cloud 3) deliverables were not available to QA.**

## 1. What to merge
- Frontend: `ProjectVault-cloud1-frontend.zip` (the real app, 33 routes).
- From the DB zip take **only** `supabase/`, `DATABASE_HANDOFF.md`, `DATABASE_ERD.md`, `DATABASE_SECURITY.md`. Do **not** copy its `app/`, `components/`, `lib/`, `package.json`, `eslint.config.mjs` — they are an older scaffold and collide with the frontend (`components/ui/Button.jsx`, `Logo.jsx`, `Reveal.jsx`, `app/layout.js`).
- QA: copy `qa/` and install per QA_SETUP.md.

## 2. Known integration blockers (must be resolved by an adapter or schema change)
| Ref | Gap | Suggested resolution |
|---|---|---|
| BUG-001 | UI `pending`/`changes_requested` vs DB `pending_review`/`revision_requested` | one mapping module (`lib/adapters`) used by every list/badge; unit-test it both directions |
| BUG-002/003/004 | `accepted`→`approved`; `revision`→`revision_request`; `comment`→`general`; `inactive`→`deactivated` or `suspended` | same adapter |
| BUG-005 | Rubric: per-criterion scores + draft | new migration (e.g. `evaluation_scores jsonb` or a child table, plus a draft flag) owned by DB agent — QA does not design it; or reduce the UI to total marks |
| BUG-006 | `.mp4` | add `video/mp4` to bucket 026 **or** remove `.mp4` from UI `accept` |
| BUG-007 | Department at sign-up | server-side step after sign-up (DATABASE_HANDOFF §19); departments for the register page need a server route (anon cannot read the table) |
| BUG-008 | Team ≤ 4 | DB trigger or API check |
| Roles | student→`user`, supervisor→`worker`, admin→`admin` | `qa:contract` role test already passes the mapping |

## 3. Required environment variables
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (browser-safe); `SUPABASE_SERVICE_ROLE_KEY` (**server only**, never `NEXT_PUBLIC_`, never in client imports — `qa:audit` S02 greps for it); QA: `QA_BASE_URL`, `QA_DB_DIR`, `QA_TEST_{STUDENT,SUPERVISOR,ADMIN}_{EMAIL,PASSWORD}` for a **dedicated test project**. See `.env.example`. Note BUG-011: fix `.gitignore` so `.env.example` is committable.

## 4. Auth tests to run once auth lands (currently BLOCKED)
1. `qa:smoke` A-rows (unauthenticated `/admin/*`, `/supervisor/*`, `/student/*`) must become 302/307/401/403 — then change their kind from FINDING to FAIL.
2. In `qa/e2e/critical-flows.spec.js` remove `test.fail` from the `[PENDING AUTH]` spec.
3. Matrix: {anon, user, worker, admin} × {each dashboard prefix, each API route} → expected allow/deny. Deny must be enforced **server-side** (proxy + route handler + RLS), not by hidden UI.
4. Role self-escalation: authenticated student sends `PATCH profiles {role:'admin'}` via supabase-js and via a crafted signUp with `data:{role:'admin'}` → role stays `user` (DB tests QA-DB-10/11 already prove this at DB level).
5. Login/logout/reset/verify; session expiry; cookies `HttpOnly; Secure; SameSite`; sign-out really clears the session (BUG-013).
6. Verify server uses `auth.getUser()`, not trust of unverified cookies.

## 5. API tests (currently BLOCKED — all endpoints in FRONTEND_HANDOFF §6 are proposals)
For each delivered endpoint: wrong method (405), valid, invalid body, missing field, wrong type, no session (401), wrong role (403), other user's id (IDOR → 403/404), nonexistent id (404), duplicate (409), DB constraint violation (4xx not 500), unexpected failure (generic message, no stack/SQL), JSON shape. Confirm the DB row changed with an independent query as the service role in the **test** project. Mass assignment: send `role`, `assigned_supervisor_id`, `proposal_status`, `released_to_students` in bodies and confirm ignored/rejected. Rate-limit login, contact and `find_student_by_registration` (SEC-006).

## 6. Storage tests (BLOCKED)
Buckets: `project-documents` (25 MB), `project-submissions` (50 MB), `avatars` (2 MB, images), all private. Path contract `<project_id>/general/<file>` | `<project_id>/<submission_id>/<file>` | `<user_id>/<file>`. Test: valid upload; disallowed MIME; oversize; other team's project path (denied); signed URL works, expires, and a modified path fails; overwrite denied (no UPDATE policy); delete only by uploader while editable/admin. Re-validate type/size server-side (SEC-008).

## 7. Re-run the DB suites on real Supabase
`supabase start && supabase db reset`, load `support/test_helpers.sql` (not `mock_supabase.sql`), run the 5 SQL files + `qa/db/06_qa_security_introspection.sql`. Cloud 2 notes this path was never run; adjust mock-dependent assertions and report.

## 8. Final acceptance checklist
- [ ] `npm run lint`, `npm run build` clean
- [ ] `qa:unit` green (replace/retire mock-data tests when mock data is removed)
- [ ] `qa:contract` **11/11 green**
- [ ] `qa:audit`: no FINDING left for S10–S14, S17
- [ ] `qa:smoke`: all A- and H-rows PASS
- [ ] 0 uses of mock data / `demoAction` in shipped flows (GEMINI.md "zero mock data"); every success toast follows a real server result
- [ ] Auth matrix §4 and API matrix §5 executed and recorded
- [ ] Storage §6 executed on real Storage
- [ ] DB suites green on real Supabase
- [ ] `qa:e2e` green at 375/390/768/1366/1920; axe scan; keyboard walkthrough
- [ ] No secrets in repo/bundle (`grep` for `service_role`, JWT prefixes in `.next/static`)
- [ ] First-admin bootstrap documented; password policy set in Supabase Auth (SEC-005)
- [ ] Vercel preview deployment smoke-tested with `QA_BASE_URL`

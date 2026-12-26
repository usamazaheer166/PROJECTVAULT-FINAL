# ProjectVault - Authentication Test Report

## Environment and honesty statement
Node 22, Next.js 16.5.1 production build, `node:test`. **No real Supabase project, e-mail service or browser was available.** Tests run against `tests/support/mock-supabase.mjs`, an in-memory emulation of GoTrue + PostgREST that mimics the DB rules this module depends on (trigger-forced role `user`, own-row RLS reads, column GRANTs, admin RPC checks). The real `@supabase/supabase-js` / `@supabase/ssr` clients and the real Next.js server are used; only the Supabase backend is simulated. **Nothing below proves behaviour of a hosted Supabase project or of e-mail delivery.**

## Commands
- `npm test` - 28 tests (unit, services, bootstrap script).
- `npm run test:integration` - builds with mock env, starts `next start`, 15 HTTP-level tests.
- `npm run lint` - 0 errors, 0 warnings. `next build` succeeds.

## Results: 43 executed, 43 passed, 0 failed
| # | Requirement | Where | Result |
|---|---|---|---|
| 1 | Student registration | services (role `user`, only `full_name` metadata, dept/reg number set server-side) | pass |
| 2 | Duplicate registration | services (neutral success, no profile change; duplicate reg number; forged/inactive department) | pass |
| 3 | Valid login (3 roles -> correct dashboards, safe `next`) | services | pass |
| 4 | Invalid login (same message wrong pw / unknown e-mail) | services | pass |
| 5 | E-mail confirmation behaviour | services (unverified blocked); link route failure paths via HTTP | pass (real e-mail **not** tested) |
| 6/7 | Password recovery (known = unknown e-mail) | services | pass |
| 8 | Password reset actually updates password, revokes sessions, weak/same/no-session rejected | services | pass |
| 9 | Logout | services/integration (revoked session blocked) | pass (the Server Action/UI button itself **not** exercised) |
| 10 | Session persistence / expiry / refresh-token rotation / invalid refresh token | integration | pass |
| 11-13 | Admin/supervisor/student route matrix, nested ids, direct URL | integration + unit | pass |
| 14 | Unauthenticated access to all protected areas, `no-store` | integration | pass |
| 15 | Privilege escalation (signup role smuggling, student/supervisor/suspended admin provisioning, rollback) | services | pass |
| 16 | Profile update authorization | services (own name/phone only; `role` update denied; other profile untouched) | pass (DB grants are emulated) |
| 18 | Open redirect (16 hostile values, post-login role check, form prop) | unit + integration | pass |
| 19 | Missing profile | services + integration | pass |
| 20 | Suspended/deactivated/pending | services + integration (no redirect loop) | pass |
| - | Service-role key absent from browser JS; public pages make zero Supabase calls; no role selector on `/register`; departments list active-only | integration | pass |
| - | First-admin bootstrap (refuses second admin, validation) | bootstrap tests | pass |

## Not executed
Hosted Supabase verification; real e-mail send/receive (confirmation, recovery, invite) and template links; clicking the UI in a browser (form rendering after changes was verified only via build/SSR HTML, not visually or by screenshots); Server Actions invoked through Next.js end-to-end (they are thin wrappers over the tested services); multi-tab behaviour; `not_configured` state with env unset (NEXT_PUBLIC vars are inlined at build); Safari/Firefox/mobile; load/rate-limit behaviour; real RLS and trigger behaviour (covered by Cloud 1's own `supabase/tests`).

## Real-project verification checklist
1. Apply `supabase/migrations`, set env vars, configure URLs/templates (`AUTH_HANDOFF.md` section 10), run `npm run bootstrap-admin -- <email> "<name>"`.
2. Register a student; confirm e-mail arrives, link opens `/auth/confirm`, then sign in -> `/student/dashboard`; check `profiles.role='user'`, department and registration number set.
3. Re-register same e-mail: neutral message, no second profile.
4. Forgot password -> e-mail -> `/reset-password` -> new password works, old fails, other sessions signed out; reuse the link -> "Link expired".
5. As admin invite a supervisor; accept invite; confirm `audit_logs` shows the admin as actor of the role change.
6. As student/supervisor open each other role's URLs and `/admin/*`: redirected. Suspend a user in the DB: next request returns to `/login?error=suspended`.
7. Sign out, press Back: no protected content; try editing `role` via browser console `supabase.from('profiles').update(...)`: denied.

# Phase 3 Test Report

Environment: Linux sandbox, Node 22. **No real Supabase project.** Build/test runs used placeholder env values (`NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54399`, dummy keys) — nothing listens there. Every number below was observed in this session after the last code change.

## Results
| Command | Result |
|---|---|
| `npm run lint` | **clean** (0 errors, 0 warnings) |
| `npm run test:auth` | **28 / 28** (mock Supabase) |
| `npm run test:backend` | **138 / 138** (7 files, fake Supabase; was 106) |
| `npm test` (auth + backend) | **exit 0** |
| `npm run qa:unit` (unit + component, jsdom) | **149 / 149** in 11 files (was 94) |
| `npm run qa:contract` | **18 / 18** (was 6 passed / 5 failed) |
| `npm run qa:audit` (static security audit) | **14 / 14** |
| `npm run test:db` (PGlite, 38 migrations + seeds) | **476 assertions, 0 failures** (was 461; +15 for migration 038, table count updated 16→17) |
| `npm run qa:db` (PGlite introspection probes) | **21 / 21** |
| `npm run build` | **success**, 52 static pages, 55 API route files compiled |
| Live smoke (`next start`, no Supabase) | see below |

Live smoke: public pages 200; dashboards 307 → `/login?next=…`; `/api/workspace` and `/api/contact` (GET) 401; cross-site POST 403 `CSRF_ORIGIN_MISMATCH`; Origin-less POST 403 `CSRF_ORIGIN_REQUIRED`; same-origin contact POST with bad input 422 with field errors; with valid input **500 `DATABASE_ERROR` because no database is reachable** (an honest failure, not a fake success); 6 security headers present.

## What the new tests cover
- **Adapters** (`qa/unit/adapters.test.js`, 20): every DB entity → UI shape, defensive fallbacks, derived chart series, BUG-012, no cross-project milestone leak.
- **Contract** (`qa/contract`, 18): every value allowed by the *real migration constraints* maps to a displayable UI value; every UI intent maps to a DB-valid value; evaluation has no draft state and the UI does not pretend; rubric = server rubric; mp4 in bucket.
- **Provider/gate** (`workspace.test.jsx`, 8): skeleton, error + retry, 401 → login, truncation notice, success toast only after server confirmation, failed refresh keeps data, `useData` guard.
- **Workflows** (`workflows.test.jsx`, 24 + `contact-form` 6 + `modal-focus` 2): student record→upload→retry-without-duplicate, big-file signed flow, creation failure, team add (success / generic refusal / bad e-mail), supervisor review (DB decision values, 10-char rule, server refusal, only under-review reviewable), feedback type mapping, milestone planner (validation, weight pre-check, server refusal), admin suspend/reactivate, self-protection, add supervisor (success and failure), assignments (assign, revoke), proposal queue, evaluation card, contact form real/failed/429/field errors.
- **Backend** (new/changed): atomic RPC contracts (`create_team`, `review_proposal`, `review_submission`, `find_student_by_email`), `criteria_scores`, milestone weight, workspace read model (caller client, caps, truncation, admin-only load), contact service, supervisor-details RPC, strict e-mail, CSRF (8), content verification of signed uploads, mp4 magic bytes, contact route public behaviour, "no mock data / no direct Supabase in client code" guards.
- **Database** (`07_contact_messages.sql`, 15): constraints, anon no access, student/supervisor see nothing, admin read/triage, column-level update grant, no delete.

## Existing tests changed (not weakened)
| Test | Change | Why |
|---|---|---|
| 5 backend tests | rewritten for atomic RPC contract | old assertions described the multi-step writes the RPCs replace |
| `utils.test.js` ×2 | now assert BUG-010/BUG-012 are **fixed** | they previously asserted the bugs |
| `auth-forms`, `contact-form` | rewritten to real behaviour | old ones asserted "preview/not connected" |
| `qa/components/demo-action.test.jsx` | **deleted** | `demoAction` no longer exists |
| `mock-data-integrity`, `data-layer` | point to `lib/fixtures/*` | modules moved; still test the marketing-preview fixtures |
| routes sweep | `POST /api/contact` excluded from "401 without credentials" | public by design; asserted separately |
| `01_schema_and_constraints.sql` | 16 → 17 tables | migration 038 |
| `vitest.config.mjs` / `setup.js` | JSX in `.js` pages, `IntersectionObserver`/`matchMedia` stubs, `server-only` stub | test environment only |

## NOT tested
Anything against a real Supabase project: login/registration/e-mail confirmation, hosted RLS through the API, Storage upload/download/signed URLs, Auth Admin invites, cron success path, notification triggers end-to-end. Browser E2E (Playwright: not installed; `qa:smoke`/`qa:e2e` still encode pre-auth behaviour and were not run). Visual/responsive review of the changed pages, accessibility audit, performance, Vercel deployment. Component tests mock the API client, so they prove client logic and request shapes, not server behaviour.

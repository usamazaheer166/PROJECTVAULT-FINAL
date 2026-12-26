# ProjectVault — Integration Inventory (Phase 1)

Inspected 2026-12-18. Method: every ZIP extracted into its own staging directory (originals untouched); nested ZIPs extracted into `_nested/` subfolders; files compared with `cmp`/`diff -rq`. Nothing was built or executed in this phase.

## 1. Input archives

| Input | Contains | Nested archive | Files | Role in final app |
|---|---|---|---|---|
| `frontend.zip` | `ProjectVault-cloud1-frontend.zip` + FRONTEND_HANDOFF.md, TESTING_REPORT.md | yes → `ProjectVault/` | 110 | **Base**: UI, routes, design system, mock data layer |
| `ProjectVault-backend.zip` | full app copy under `ProjectVault/` | no | 254 | **API layer**: 52 route files / 76 handlers, services, validations, API client, tests |
| `ProjectVault-database-final.zip` | full app copy under `ProjectVault/` | no | 104 | **Database**: `supabase/` (37 migrations, seeds, SQL tests) + `docs/` |
| `claude2.zip` | `ProjectVault-auth.zip` + 4 AUTH_*.md | yes → `ProjectVault/` | 193 | **Auth**: Supabase SSR auth, proxy, server actions, role guards |
| `files.zip` | `ProjectVault-QA.zip` + 8 QA docs + `_.env.example` | yes → `ProjectVault-QA/` | 43 | **QA**: `qa/` test suites, audit/bug/regression reports |
| `GEMINI.md`, `FRONTEND_HANDOFF.md`, `TESTING_REPORT.md` | standalone documents | – | 3 | Requirements / handoff |
| `ProjectVault-database.zip` (older) | **not provided** | – | – | Out of scope per brief |

## 2. What each module actually contains

### Frontend (Cloud 1) — 33 pages, 0 API routes, 39 components, 8 lib files
- Stack: Next 16.5, React 19.3, Tailwind v4, framer-motion, lucide-react, sonner, self-hosted Sora/Manrope. JavaScript only.
- Data is **100% mock** (`lib/mock-data.js` → `lib/data.js` selectors). Every write calls `demoAction()` ("preview only").
- No `error.js` / `global-error.js`, no route protection, no `proxy.js`.

### Backend (Cloud 3) — 33 pages, 52 route files, 39 components, 39 lib files
- `app/` pages and `components/` are **byte-identical to the frontend** (diff shows only `app/api` added). The UI is **not wired** to the API.
- `lib/server/*` (10), `lib/services/*` (14), `lib/validations/*` (6), `lib/api-client/client.js` (unused), `tests/` (5 suites, 106 mocked tests), `vercel.json` (daily cron `/api/cron/deadlines`).
- Own auth adapter `lib/server/auth.js` (Bearer token or `@supabase/ssr` cookie fallback) and own client factories `lib/server/supabase.js`.
- `package.json` sets `"type": "module"`; `@supabase/ssr ^0.5.2`, `@supabase/supabase-js ^2.45.0`.
- Contains `supabase/` = migrations **1–28 only** (byte-identical to the final DB's 1–28).
- Not run by its author: `npm install`, lint, build, real-DB/RLS tests, cookie-session path, frontend integration.

### Database final (Cloud 1/DB) — 37 migrations, 16 tables + 4 views
- Migrations 1–28 baseline + **29–37**: profile department provisioning, supervisor fields, `evaluations.criteria_scores`, mp4 submissions, milestone weight + max-4 team trigger, workflow RPCs (`create_team`, `find_student_by_email`, `review_proposal`, `review_submission`), dashboard views, two suspended-user security fixes.
- Seeds, SQL test suite (461 assertions on PGlite, not real Supabase), `docs/` (9 documents).
- **Also contains an older frontend scaffold** (`app/page.js`, `components/{landing,layout,sections,ui}`, `lib/landing-data.js`) — must NOT be merged over the real frontend (confirmed by QA BUG report).
- `package.json` lacks the fontsource packages; no Supabase client packages.

### Auth (Cloud 2) — 34 pages, 1 route (`app/auth/confirm`), 42 components, 21 lib files
- Overlays the frontend: changes `app/(auth)/*` pages, adds `reset-password`, `app/actions/auth.js`, `app/auth/confirm/route.js`; modifies the three role `layout.js`; modifies `AuthForms`, `AuthShell`, `DashboardLayout`, `DashboardNavbar`, `DashboardSidebar`, `WelcomeBanner`; adds `ProfileDialog`, `SignOutButton`, `ViewerContext`; `lib/auth/*` (8), `lib/supabase/*` (5), `proxy.js`, `scripts/bootstrap-admin.mjs`, `tests/*.mjs`.
- Pages still read **mock data**; only auth/session/profile are real.
- `@supabase/ssr ^0.10.3`, `@supabase/supabase-js ^2.120.1`.
- Contains its own copy of `supabase/` (migrations 1–28 identical to final DB).

### QA (Cloud 4) — `qa/` (unit, component, contract, db, e2e, smoke, security) + 8 reports
- Written against the **mock frontend + 28-migration DB**; contract tests and several reports are therefore stale in places (see conflict report).

## 3. Duplicate-file census (verified)
| Area | Result |
|---|---|
| Migrations 1–28: backend vs final DB vs auth | **all 28 byte-identical in all three** |
| Migrations 29–37 | only in final DB |
| `supabase/seed/01_dev_reference_data.sql` | backend copy differs from final DB (final adds Data Science, Textile Engineering) |
| `supabase/tests/*` | backend lacks `06_integration_additions.sql`, `introspect.mjs`; README/TEST_REPORT differ |
| frontend `app/` + `components/` vs backend | identical (backend adds `app/api` only) |
| frontend vs auth | differ only in the auth files listed above |
| `DATABASE_*.md` | copies in backend (28-migration era) and auth; updated versions in final DB `docs/` |

## 4. Source-document inventory
Read in full or in substantive part: GEMINI.md, FRONTEND_HANDOFF.md, TESTING_REPORT.md, BACKEND_HANDOFF.md, FRONTEND_API_MAPPING.md (first sections), API_DATABASE_DEPENDENCIES.md (gap table), AUTH_HANDOFF.md, DB CHANGELOG.md, QA BUG_REPORT.md, QA SECURITY_AUDIT_REPORT.md. Skimmed by listing only: remaining API_*, AUTH_*, DATABASE_*, QA_* documents — to be read as each phase needs them.

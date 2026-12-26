# Phase 2 Merge Report — Baseline Application

Status: **Phase 2 checkpoint reached.** One merged, installable, lint-clean, buildable Next.js project exists in `PROJECTVAULT-FINAL/`. It is a *baseline*: authentication and the API exist, but **the UI pages still read mock data** (Phase 3 work). No real Supabase integration has been verified.

## 1. Modules merged
| Module | Merged how |
|---|---|
| Frontend (`frontend.zip`) | Base tree: `app/`, `components/`, `lib/*` UI utilities, fonts, styles, configs. Unmodified design |
| Auth (`claude2.zip`) | Overlaid by tar (excluding its `supabase/`, `package.json`, stale docs): `lib/auth`, `lib/supabase`, `proxy.js`, `app/actions`, `app/auth`, `(auth)` pages incl. new `reset-password`, 3 role layouts, 4 modified + 3 new auth/dashboard components, `scripts/bootstrap-admin.mjs`, `tests/*.mjs` |
| Backend (`ProjectVault-backend.zip`) | Added only: `app/api/**` (52 route files), `lib/server`, `lib/services`, `lib/validations`, `lib/api-client`, `vercel.json`; its tests moved to `tests/backend/`. Its duplicate pages/components were **not** copied (verified identical to the frontend) |
| Database (`ProjectVault-database-final.zip`) | `supabase/` (37 migrations, seeds, SQL tests, runner) and `docs/` → `docs/database/`. Its stale frontend scaffold was **not** copied |
| QA (`files.zip`) | `qa/` suites; reports in `docs/qa/` as reference only |
| Module docs | `docs/modules/{frontend,backend,auth}/` |

Originals and `staging/` extractions were never modified.

## 2. Conflicts resolved
| Phase 1 ID | Resolution |
|---|---|
| C-3 two Supabase/auth layers | Unified on the auth module's cookie session — see `AUTH_INTEGRATION_DECISION.md` |
| C-10 stale scaffold in DB zip | Excluded |
| C-11 package.json/lockfile | One `package.json`, fresh `package-lock.json`, `npm ci` verified |
| C-12 three `supabase/` copies | Only the final DB copy; 28/28 first migrations byte-identical to the backend copy; all 37 identical to the DB source |
| C-13 `.gitignore` ignoring `.env.example` | Auth's `.gitignore` (`.env*` + `!.env.example`) |
| C-14 differing `.env.example` | One union file, each variable documented, matches `process.env` usage in code |
| S-1 no route protection | Present via `proxy.js` + role layouts; smoke-tested (307 redirects) |
| S-2 / S-3 security headers, `X-Powered-By` | Added in `next.config.mjs`; observed in live responses |
| BUG-009 no `error.js` | Added `app/error.js`, `app/global-error.js` |
| BUG-005/006/007/008 | Fixed in the DB (migrations 029–033); contract tests corrected to read the final schema |
| BUG-013 sign-out | Auth's `SignOutButton`; not exercised against a real session |

## 3. Files modified relative to their source of truth
- `lib/server/auth.js`, `lib/services/cron.service.js`, `lib/api-client/client.js` (auth unification); `lib/server/supabase.js` deleted.
- `next.config.mjs` (headers, `poweredByHeader:false`).
- New: `app/error.js`, `app/global-error.js`, `qa/helpers/server-only-stub.js`, unified `package.json`, `package-lock.json`, `.env.example`.
- `tests/backend/*.js`: relative import depth only (`../lib` → `../../lib`).
- QA (corrections, not weakening): `qa/components/auth-forms.test.jsx` rewritten for the server-action forms (16 tests); `qa/contract/…` (rubric and mp4 tests now read the final schema); `qa/unit/navigation-routes.test.js` (33→34 routes); `qa/vitest.config.mjs` (+`server-only` stub alias); `qa/security/static-audit.mjs` (S02/S03/S05 scoped to real risk: service role only in `server-only` files, comments ignored, no private env in client components); `qa/db/run-extra.mjs` (path); `qa/db/06_qa_security_introspection.sql` (allow-list 6 → 11 documented RPCs, still strict).
- Not touched: all 37 migrations, seeds, SQL tests, all UI components/pages.

## 4. Results (observed; details in BUILD_VERIFICATION_REPORT.md)
npm ci ✅ · lint ✅ · auth tests 28/28 ✅ · backend tests 106/106 ✅ · QA unit/component 94/94 ✅ · static audit 14/14 ✅ · DB SQL suite 461/461 (PGlite) ✅ · QA DB probes 21/21 (PGlite) ✅ · production build ✅ · live smoke ✅ · **QA contract 6/11 ❌ (5 real open gaps)**.

## 5. Remaining errors / risks
See `UPDATED_INTEGRATION_ISSUES.md`. Headline: UI still on mock data (C-1), backend not yet using the migration 029–037 RPCs/columns (C-5), enum mapping adapter missing (C-4), nothing verified against real Supabase (C-2).

## 6. Required for Phase 3 (frontend ↔ API wiring)
1. **Supabase project** (URL, anon key, service-role key) for any end-to-end verification; otherwise only mock-level tests are possible. Please tell me if you will provide one.
2. Update services to the final schema: `create_team`, `review_proposal`, `review_submission`, `find_student_by_email`, `criteria_scores`, `weight_percentage`, supervisor fields, dashboard views; confirm embedded-select FK names against the real migrations.
3. Build the DB→UI mapping adapter (statuses, feedback types, user status) and re-baseline the contract tests against it.
4. Replace `lib/data.js` selectors with API-backed loaders; replace each `demoAction` write point; keep loading/empty/error states.
5. Decide product behaviour for evaluation "draft" (no DB support), contact form (no table), admin "add supervisor" (needs Auth admin API).
6. Upload path: proposal file after draft creation; >4 MB via signed upload; magic-byte validation check.
7. Decide whether to tighten CSP (nonce-based) and add CSRF verification.

## 7. How to resume
`PROJECTVAULT-FINAL/` is self-contained. `npm ci`, set `.env.local` from `.env.example`, `npm run lint && npm test && npm run build`. `PROJECTVAULT-PHASE2.zip` is the frozen baseline (no `node_modules`/`.next`).

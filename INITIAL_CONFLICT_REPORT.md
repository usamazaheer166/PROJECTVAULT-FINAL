# ProjectVault — Initial Conflict Report (Phase 1)

Severity: **Critical** blocks a working app · **High** wrong behaviour/security · **Medium** · **Low**.
"Verified" = confirmed by file comparison or source reading in this session. Nothing has been built or run yet.

## A. Integration gaps (the real work)
| ID | Sev | Finding | Evidence |
|---|---|---|---|
| C-1 | **Critical** | **The UI is not connected to the API or the DB in any package.** Backend's pages/components are identical to the frontend; auth's pages still read `lib/mock-data.js`; every write is `demoAction`. Dashboards, tables and forms must all be rewired. | `diff -rq` frontend vs backend; handoffs |
| C-2 | **Critical** | **No package was ever built, linted or run against a real Supabase.** Backend: no `npm install/lint/build`; DB: PGlite only; auth: mock-Supabase tests. First real build may expose errors. | BACKEND_HANDOFF §J; DB docs; AUTH docs |
| C-3 | High | **Two parallel Supabase/auth layers**: `lib/supabase/*` + `lib/auth/*` (auth) vs `lib/server/supabase.js` + `lib/server/auth.js` (backend). Different `@supabase/ssr` versions (0.10.3 vs 0.5.2). Must be unified so API routes authenticate through one path. | file listings; package.json |
| C-4 | High | **API response shape ≠ UI shape**: API returns DB snake_case/enum names; UI expects mock shapes (`status: pending/changes_requested`, `accepted`, feedback `revision/comment`, user `inactive`, etc.). A mapping adapter is required. | QA BUG-001..004; FRONTEND_API_MAPPING §C |
| C-5 | High | **Backend was written against migrations 1–28.** It does not use the new RPCs (`create_team`, `review_proposal`, `review_submission`, `find_student_by_email`), `criteria_scores`, `weight_percentage`, supervisor fields or dashboard views, so non-atomic multi-step writes (`TEAM_PARTIAL`, `REVIEW_PARTIAL`) remain, evaluation rubric breakdown is discarded, milestone weights ignored, invite-by-email unsupported. Needs service updates against the real 29–37 definitions. | BACKEND_HANDOFF; DB CHANGELOG; grep of services |
| C-6 | High | **Auth ↔ backend contract gaps** listed by the backend: unauthenticated department list for register, supervisor-account creation (Auth admin API), login/register rate limits. Auth package addresses departments via service role; supervisor creation and the admin "Add supervisor" flow must be verified. | BACKEND_HANDOFF §L |
| C-7 | Medium | Features with **no DB/API support** per the sources: contact form (no table), activity feed (view `v_project_activity` now exists), evaluation "draft" state (DB has none; `released_to_students` is the closest), `supervision_capacity` not enforced. Must be implemented only where the schema supports it, otherwise documented as unsupported. | API_DATABASE_DEPENDENCIES; DB CHANGELOG |
| C-8 | Medium | Proposal file upload is a separate step after draft creation (not multipart on `POST /projects`); files >4 MB need signed uploads because of Vercel body limits. UI contract says proposal ≤10 MB, submissions ≤50 MB. | BACKEND_HANDOFF |
| C-9 | Medium | UI invites teammates by **e-mail**, old backend by **registration number**. New DB RPC `find_student_by_email` exists but backend doesn't call it. | gap #9 |

## B. Duplicate / conflicting files
| ID | Sev | Finding |
|---|---|---|
| C-10 | High | `ProjectVault-database-final` contains a **stale frontend scaffold** (`app/page.js`, `components/*`, `lib/landing-data.js`). Merging it would overwrite the real frontend. Take only `supabase/` and `docs/`. |
| C-11 | Medium | `package.json` conflicts: backend has `"type":"module"` and `node --test tests/*.test.js`; auth has a different test command and `.mjs` tests; DB-final lacks fontsource deps. Must be merged into one scripts/deps set. `package-lock.json` in backend is stale. |
| C-12 | Medium | Three copies of `supabase/` and `DATABASE_*.md` at different versions (28-migration copies in backend and auth). Use final-DB only. |
| C-13 | Low | `.gitignore` `.env*` ignores `.env.example` in frontend/backend (auth fixed it with `!.env.example`). Use auth's. |
| C-14 | Low | `.env.example` differs per package (backend: `CRON_SECRET`, `TEAM_MAX_MEMBERS`, `DIRECT_UPLOAD_MAX_BYTES`; auth: `NEXT_PUBLIC_SITE_URL`). Union needed. |

## C. Security observations carried into integration
| ID | Sev | Finding | Status in sources |
|---|---|---|---|
| S-1 | High | No route protection in the frontend (QA SEC-001) | **Addressed** by auth `proxy.js` + layouts — must be verified when built |
| S-2 | Medium | No security headers / `X-Powered-By` (QA SEC-002/003) | Open in all packages — fix in `next.config` |
| S-3 | Medium | Sign-out was a plain link (BUG-013) | **Addressed** by auth `SignOutButton` — verify |
| S-4 | Medium | Min password length 6 vs UI 8 (SEC-005) | **Addressed** in final DB `config.toml` — must also be set on the real Supabase project |
| S-5 | Low | Registration-number lookup enumeration (SEC-006); rate limiting is per-instance in memory (backend) | Open — document limitation for serverless |
| S-6 | Info | File type checks are extension-based in UI; server must re-validate (SEC-008) | Backend validation exists; magic-byte check not verified |
| S-7 | High (design) | Service-role key use must stay server-only (auth's `lib/supabase/admin.js` is `server-only`; backend uses it only in cron) | To verify by grep after merge |

## D. QA-reported UI↔DB defects and their status
| QA ID | Status after reading the final DB |
|---|---|
| BUG-005 rubric not storable | **Fixed in DB** (migration 031) — backend must write `criteria_scores` |
| BUG-006 mp4 rejected | **Fixed in DB** (032) |
| BUG-007 department at signup | **Fixed in DB** (029) + auth flow |
| BUG-008 team size | **Fixed in DB** (033 trigger, max 4) |
| BUG-001..004 enum mismatches | **Open** — need the mapping adapter (C-4) |
| BUG-009 no `error.js` | **Open** |
| BUG-010/012 utils validation/date crash | **Open** |
| BUG-013/014 sign-out / remember-me | Addressed by auth (verify) |
| QA contract tests | Stale: assert the old mock-vs-28-migration mismatches; must be re-baselined, not deleted |

## E. Integration plan (next phases)
1. **Baseline merge** in `PROJECTVAULT-FINAL/`: frontend → overlay auth → add backend API/services/tests → add final-DB `supabase/` + `docs/` → add `qa/`. Unified `package.json`, regenerated lockfile. Then `npm install`, `lint`, `build` to expose real breakage before changing behaviour.
2. **Unify the auth/client layer** (C-3) and verify `proxy.js` + route guards.
3. **Database reconciliation**: confirm FK constraint names used by backend embedded selects against the actual migrations; update services to use RPCs 029–037 (C-5).
4. **Wire the UI**: rewrite `lib/data.js` into API-backed loaders + mapping adapter; replace every `demoAction` site with real calls; keep design, add `error.js`.
5. **Storage/upload**, then **QA re-baseline**, security headers, Vercel config, documentation.

Items I cannot do without your input: a real Supabase project (URL/keys) for end-to-end tests. Without it, DB/RLS/Auth/Storage behaviour can only be verified on the mock/PGlite harnesses the packages already ship, and I will label every result accordingly.

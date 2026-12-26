# ProjectVault — QA_TEST_REPORT.md (Cloud 4)

Executed 2026-12-18 in a Linux sandbox: Node 22.23.5, npm 10.9.9, Next.js 16.5.1, React 19.3.1, Vitest 3.2.7, jsdom 31.3.0. Every number below comes from a command that was actually run; raw outputs are in `qa/results/`.

## Results by suite

| # | Suite / command | Passed | Failed | Blocked/Not run | Notes |
|---|---|---|---|---|---|
| 1 | `npm run lint` (original app) | clean | 0 | | 0 errors / 0 warnings; also clean on `qa/` |
| 2 | `npm run build` | success | 0 | | 32 pages generated; 3 dynamic `[id]` routes |
| 3 | `npm audit --omit=dev` | 0 vulnerabilities | | | dev deps not audited separately |
| 4 | `qa:unit` (Vitest: unit + component) | **92** | 0 | | 8 files: utils, data layer, mock-data integrity, nav→route check, Auth forms, FileUpload, ContactForm, demoAction |
| 5 | `qa:contract` (UI ↔ DB vocabulary) | 4 | **7** | | Real integration gaps = BUG-001…006 |
| 6 | `qa:audit` (static security) | 8 | 0 | | + 6 recorded findings (SEC/BUG) |
| 7 | `qa:smoke` (HTTP, prod server :3100) | 36 | 0 | | 33 routes + 404 + not-found state + API1 pass; 9 recorded findings (4 unauthenticated dashboards → 200; 5 missing headers) |
| 8 | Cloud 2 DB suite (`supabase/tests/runner`, PGlite) | **331 assertions** | 0 | | 28 migrations applied; mock Supabase harness |
| 9 | `qa:db` (QA extra SQL, same harness) | **21** | 0 | | catalog + negative RLS tests |
| 10 | `qa:e2e` Playwright | — | — | **Not run** | Browser download blocked in sandbox. 6 specs × 5 viewports written, unexecuted |

Totals of executed *test assertions/cases*: 92 + 11 + 14 + 45 + 331 + 21 = 514 checks; **7 failed (all in suite 5)**; 15 "findings" are known gaps recorded as non-failing in suites 6–7 and listed in the bug/security reports.

### Failed tests (suite 5) — all application/integration gaps, not test bugs
1. project statuses `pending`, `changes_requested` absent in DB (BUG-001)
2. submission status `accepted` absent (BUG-002)
3. feedback types `revision`, `comment` absent (BUG-003)
4. user status `inactive` absent (BUG-004)
5. rubric criteria have no columns (BUG-005)
6. no `draft` state on evaluations (BUG-005)
7. `video/mp4` not allowed in storage bucket (BUG-006)

Two tests of mine failed on first run because of my own mistakes (a regex label and a wrong seed-row assumption); I corrected the tests, not the app.

## Blocked / pending (nothing here is "passed")
- BLOCKED — AUTH: registration, login, logout, reset, email verification, session persistence/expiry, cookies, protected pages, role-based page access (no Supabase client exists in the frontend).
- BLOCKED — API: every endpoint in FRONTEND_HANDOFF §6 is *proposed only*; `GET /api/me` returns 404 (smoke API1). No route handlers or server actions exist.
- BLOCKED — Live Supabase: RLS/Storage verified only on PGlite with a mock; signed URLs, `owner_id`, GoTrue JWTs, Option B (real local Supabase) not run.
- BLOCKED — Browser: responsive widths (375/390/768/1366/1920), keyboard/focus, modals, dropdowns, refresh behaviour, console errors, contrast, screen reader. Cloud 1 reports these as passing at other widths; **not independently confirmed**.
- NOT RUN — Lighthouse/perf, dev-server startup, Vercel deployment.

## Environment limitations (not app defects)
No Chromium/Playwright browser (download host not on network allow-list); no Docker/Supabase CLI; PGlite instead of real Postgres/Supabase.

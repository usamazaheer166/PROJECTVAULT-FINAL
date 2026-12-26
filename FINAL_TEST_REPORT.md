# ProjectVault — Final Test Report

**Audit & Regression Date:** 2026-12-26  
**Environment:** Windows 11, Node.js `v22.14.0`, npm `10.9.2`, Next.js `16.5.3` (Turbopack), React `19.3.1`, Vitest `3.2.7`, PGlite (local PostgreSQL), Playwright Chromium `161.0.8219.4`.

> **Honesty & Environment Distinction:** Real Supabase credentials were not configured in this workspace. All tests below ran locally against mocks, PGlite PostgreSQL, an in-memory mock Supabase HTTP server, and the compiled local Next.js production server. Live hosted Supabase tests are explicitly marked **BLOCKED**.

---

## 1. Executed Test Results (All Re-Run After Final Audit Fixes)

| # | Test Suite / Command | Test Type | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|
| 1 | `npm run lint` | Static analysis (ESLint) | 0 errors, 0 warnings | 0 errors, 0 warnings | **PASS** |
| 2 | `npm run test:auth` | Auth unit, service & bootstrap (mock Supabase) | All 28 auth & security tests pass | **28 / 28 passed** | **PASS** |
| 3 | `npm run test:backend` | 55 API routes, RBAC, CSRF, validation, storage + `.mp4` | All 138 backend tests pass | **138 / 138 passed** (29 suites) | **PASS** |
| 4 | `npm run qa:unit` | Vitest unit + React component workflows (jsdom) | All 159 tests across 12 files pass | **159 / 159 passed** (12 files) | **PASS** |
| 5 | `npm run qa:contract` | Real SQL migration enums ↔ UI adapters | All 18 contract assertions pass | **18 / 18 passed** | **PASS** |
| 6 | `npm run qa:audit` | Static security & hygiene audit | 14/14 pass, 0 findings, 0 fail | **14 / 14 passed** (0 findings) | **PASS** |
| 7 | `npm run test:db` | Simulated PostgreSQL (PGlite): 38 migrations + 7 SQL suites + 2 seeds | All 476 assertions pass, 0 failures | **476 / 476 passed** (0 failures) | **PASS** |
| 8 | `npm run qa:db` | Simulated PostgreSQL (PGlite): RLS, grants & IDOR probes | All 21 security probes pass | **21 / 21 passed** | **PASS** |
| 9 | `npm run build` | Next.js 16.5.3 Turbopack production build | Clean build, exit 0 | **Compiled & generated 55/55 static pages + 55 API routes + Proxy** | **PASS** |
| 10 | `node --test tests/integration.test.mjs` | Live Next.js production server + mock Supabase HTTP integration | All 15 proxy/SSR/role-matrix/token-rotation/bundle-scan tests pass | **15 / 15 passed** (2.48s) | **PASS** |
| 11 | `npm run qa:smoke` | Live local production server HTTP/CSRF/header smoke checks | All 35 checks pass, 0 findings | **35 / 35 passed** (0 findings) | **PASS** |
| 12 | `npm run qa:e2e` | Playwright Chromium E2E (`360px`, `768px`, `1440px`) | All 21 tests pass (overflow, Midnight Indigo dark/light toggle, 3-role preview switch, register/login/forgot/contact validation, auth redirects, mobile menu, Tab focus) | **21 / 21 passed** (1.2m) | **PASS** |
| 13 | Hosted Supabase live workflows | Real Supabase Auth + Postgres + Storage + Cron | Full E2E with real DB | Not executed — no real `.env.local` credentials provided | **BLOCKED** |
| 14 | Live Vercel deployment check | Production cloud deployment | Live HTTPS smoke | Not executed — requires explicit deployment permission | **BLOCKED** |

**Total Automated Checks Passed:** **925 passed, 0 failed.**

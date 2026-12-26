# ProjectVault — Testing Guide

This guide explains how to run every automated test suite included in ProjectVault on **Windows** (`npm.cmd`) or **macOS/Linux** (`npm`).

---

## 1. Quick Verification Matrix

| Command | Test Layer | Requires Live Supabase? |
|---|---|---|
| `npm run lint` | ESLint static code & React 19 hook rules | No |
| `npm run test:auth` | Auth unit, service & admin bootstrap tests (mock Supabase) | No |
| `npm run test:backend` | 55 API routes, RBAC, CSRF, validation, rate limits, storage & `.mp4` rules | No |
| `npm run qa:unit` | Vitest unit + React component workflows (jsdom) | No |
| `npm run qa:contract` | Real SQL migration CHECK enums ↔ UI adapter contracts | No |
| `npm run qa:audit` | Static security & hygiene audit (14 checks) | No |
| `npm run test:db` | All 38 migrations + 2 seeds + 7 SQL/RLS suites on **PGlite** | No (local WASM Postgres) |
| `npm run qa:db` | 21 RLS, grant, SECURITY DEFINER & IDOR probes on **PGlite** | No (local WASM Postgres) |
| `npm run test:integration` | Production `next build` + live Next.js server HTTP tests (`proxy.js`, SSR role matrix, token rotation, logout, open redirect, bundle secret scan) | No (in-memory mock Supabase server) |
| `npm run qa:smoke` | Live HTTP smoke test against a running server (public 200s, auth 307s, API 401s, CSRF 403s, 6 security headers) | No |
| `npm run qa:e2e` | Playwright Chromium E2E across `360px`, `768px`, and `1440px` viewports | No (public/auth/theme/redirect flows) |

---

## 2. Running Smoke & Playwright E2E Locally

```cmd
REM One-time browser install
npx.cmd playwright install chromium

REM Build production bundle
npm.cmd run build

REM Option A: Let Playwright auto-start the production server on port 3100
npm.cmd run qa:e2e

REM Option B: Start server manually in terminal 1, then probe in terminal 2
npx.cmd next start -H 127.0.0.1 -p 3100
set QA_BASE_URL=http://127.0.0.1:3100
npm.cmd run qa:smoke
npm.cmd run qa:e2e
```

---

## 3. Running Live Hosted Supabase Checks

Once `.env.local` contains real Supabase credentials and all 38 migrations are applied, execute the manual end-to-end checklist in [SUPABASE_SETUP.md](./SUPABASE_SETUP.md) §6 to verify real Auth email delivery, hosted RLS, private Storage signed URLs, and `/api/cron/deadlines`.

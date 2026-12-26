# ProjectVault — Final Bug Report

Status legend: ✅ Fixed & verified by regression tests · ⏸️ Blocked / External configuration / Future hardening.

---

## 1. Bugs Found & Fixed (Initial Consolidation + Independent Audit)

| ID | Priority | Bug Discovered | Resolution & Verification |
|---|---|---|---|
| **F-1** | **High** | `.mp4` submission uploads were blocked by `lib/server/constants.js` (`MIME_BY_EXT` omitted `mp4: ["video/mp4"]` despite migration `032` & `magicBytesMatch`). | Added `mp4: ["video/mp4"]` to `MIME_BY_EXT` and blocked `mp4` on `project-documents`. Verified in `tests/backend/documents.test.js`. ✅ |
| **F-2** | **High** | `app/student/submissions/page.js` and `app/student/milestones/page.js` only matched `p.status === "in_progress"`, locking students out of milestones and first submissions on newly `approved` projects. | Updated both pages to select `in_progress` → `approved` (and `completed` on milestones). Verified by new Vitest regression test in `phase4-features.test.jsx`. ✅ |
| **F-3** | **High** | `jsdom@31.3.0` pulled `undici@8.14.1` requiring Node `>= 22.19.0`, crashing Vitest immediately on Windows Node `22.14.0` / `20.9+`. | Pinned `jsdom` to `^26.1.0`. All 159 Vitest tests + 18 contract tests pass on Windows Node `22.14.0`. ✅ |
| **F-4** | **High** | Next.js 16.5.3 Turbopack panicked with an infinite symlink loop in `supabase/tests/runner/node_modules/projectvault` after running `npm run test:db`. | Added `@source not "../supabase"`, `@source not "../tests"`, `@source not "../qa"` to `app/globals.css`. `next build` succeeds cleanly after `test:db`. ✅ |
| **F-5** | **High** | Next.js 16.5.3 Turbopack on Windows mis-resolved `./files/sora-*.woff2` across dual `@fontsource-variable/*` JS imports. | Self-hosted `Sora Variable` and `Manrope Variable` `.woff2` files in `public/fonts/` with explicit `@font-face` rules in `globals.css`. ✅ |
| **F-6** | **High** | `tests/integration.test.mjs` failed on Windows (`new URL("..", import.meta.url).pathname` leading slash + `spawn("npx")`). | Fixed with `fileURLToPath` + `process.execPath` invoking `node_modules/next/dist/bin/next`. All 15 HTTP integration tests now pass on Windows (`2.48s`). ✅ |
| **F-7** | **Medium** | `ProjectDetail.jsx` proposal revision modal passed `maxMb={10}` instead of `<FileUpload maxSizeMB={10} />`. | Fixed prop name to `maxSizeMB={10}` and added Draft Deletion (`DELETE /api/projects/:id`) + Phase-2 Status Update (`PATCH /api/projects/:id/status`). ✅ |
| **F-8** | **Medium** | Append-only feedback corrections (`PATCH /api/feedback/:id`) caused duplicate cards because `workspace.service.js` omitted `supersedes_id`. | Selected `supersedes_id`, filtered superseded rows in `buildWorkspace()`, and added `(edited)` indicator in `FeedbackList`. Verified by unit regression test. ✅ |
| **F-9** | **Medium** | Multi-file submissions only downloaded the first attached file (O-5), and users had no document deletion UI. | Added multi-file modal in `SubmissionsTable` + individual Download/Delete controls in `SubmissionsTable` and `ProjectDetail`. ✅ |
| **F-10** | **Medium** | Admin Projects proposal queue lacked a direct `Request changes` (`request_revision`) action. | Added `Changes` action + required-comment ConfirmationDialog in `app/admin/projects/page.js`. ✅ |
| **F-11** | **Medium** | Missing UIs for Contact Inbox, Departments, Academic Sessions, Supervisor Capacity, Milestone Edit/Delete, Team Rename/Transfer/Remove, Proposal Edit/Resubmit, Per-Notification Read, and Pagination. | Built all missing pages, modals, drawers, and controls wired to existing APIs with component tests (`qa/components/phase4-features.test.jsx`). ✅ |
| **F-12** | **Medium** | Stale `qa:smoke`, stale `qa:e2e`, and stale `Footer.jsx` sample-data disclaimer. | Updated `qa:smoke` (35/35 pass), installed Playwright + Chromium and expanded `qa:e2e` across `360px`/`768px`/`1440px` (21/21 pass), updated `Footer.jsx`. ✅ |
| **F-13** | **Low** | POSIX-only `test:integration` script in `package.json`, missing Windows `setup.bat` Node-version/env checks, and `qa/helpers/setup.js` synchronous `IntersectionObserver` TDZ error. | Added `scripts/run-integration.mjs`, hardened `setup.bat` (Node `>=20.9` check + `.env.local` key validator), deferred observer callback via `queueMicrotask`. ✅ |

---

## 2. Open / Blocked Items

- **O-1 (High — BLOCKED):** Real hosted Supabase verification pending user credentials in `.env.local`.
- **O-2 (Medium — Infra):** In-memory rate limiter is per-instance on Vercel; layer Vercel Firewall or Upstash Redis in production.
- **O-3 (Low — Product):** Evaluations follow `recorded` → `released`; adding a mutable draft state requires a future product decision + migration `039`.
- **O-4 (Low — Hardening):** Nonce-based CSP for `script-src` recommended for strict CSP Level 3 environments.
- **O-5 (Low — DevDeps):** Dev-only `vitest@3.2.7`/`jsdom@26.1.0` advisories documented in `SECURITY_AUDIT_REPORT.md` (zero production runtime vulnerabilities).

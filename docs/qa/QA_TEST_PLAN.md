# ProjectVault — QA_TEST_PLAN.md (Cloud 4)

Status key: **PASS / FAIL** = executed; **FINDING** = executed, known gap recorded; **BLOCKED** = needs another agent's deliverable; **NOT RUN** = runnable but no tool available here.

## 1. Strategy
Test pyramid with no invented behaviour: (a) pure unit tests on `lib/`; (b) React Testing Library component tests for forms/upload (the only real client logic); (c) **contract tests** parsing the real migrations against the frontend's vocabulary; (d) static + live HTTP security checks; (e) SQL negative tests for RLS/grants/storage; (f) Playwright E2E for browser behaviour (written, not executable here). Mock data is never treated as proof of backend function.

## 2. Frontend page checklist (33 routes)
Executed for every route: loads (HTTP 200/307) — PASS (`qa:smoke`). Browser-level columns are NOT RUN.

| Page group | Loads | Forms/validation | Loading/empty/error | Mobile/keyboard |
|---|---|---|---|---|
| Landing, About, Features, How it works | PASS | – | n/a | NOT RUN |
| Contact | PASS | PASS (4 tests) | success=honest "not sent" PASS | NOT RUN |
| Login / Register / Forgot password | PASS | PASS (14 tests) | honest "not connected" PASS | NOT RUN |
| Student ×9, Supervisor ×7, Admin ×9 pages | PASS | upload PASS (12); other forms (proposal, team, review, evaluation, assignment) **NOT RUN** (no browser; logic lives inside large client components) | `loading.js` exists for each role; **no `error.js` (BUG-009)**; unknown project id → "not found" PASS | NOT RUN |
| Unknown URL | 404 PASS | | | |
| Notifications, profile menu, settings, search | present in navbar; behaviour NOT RUN; settings page does not exist | | | |

## 3. Test cases

### Unit / component (executed, 92 PASS)
UT-01..24 utils (formatDate, initials, titleCase, EMAIL_PATTERN incl. weakness BUG-010, invalid date BUG-012); UT-25..38 data selectors; UT-39..55 mock-data referential integrity; UT-56..61 nav→route; CT-01..05 Login; CT-06..13 Register (no role field, weak passwords, mismatch, success wording); CT-14 Forgot password; FU-01..12 FileUpload (ext case, double extension, size boundary at 10 MB, single/multi, renamed-file limitation); CF-01..04 Contact (19 vs 20 chars, markup rendered as text); DA-01 demoAction.

### Contract (executed, 4 PASS / 7 FAIL) — see QA_TEST_REPORT.md.

### Static & HTTP security (executed)
S01–S17 and R/N/A/H/API rows in `qa:audit`, `qa:smoke`.

### Database (executed, 21 + Cloud 2's 331)
QA-DB-01…22 (catalog invariants, anon/student negative tests). Pending on real Supabase: see §4.

## 4. Pending test cases (BLOCKED)
| ID | Case | Needs |
|---|---|---|
| AUTH-01..12 | register, login, wrong/missing credentials, logout, reset, email verify, session persistence/expiry, cookie flags (HttpOnly/Secure/SameSite) | Cloud 2 auth |
| RBAC-01..08 | user→/admin denied (page + API), worker→admin ops denied, role self-change via client denied, expired-session redirect, server verification via `auth.getUser()` | Cloud 2 |
| API-xx | for each endpoint: method, valid, invalid, missing, wrong type, 401, 403, 404, duplicate, constraint violation, 500, status + JSON shape; DB row actually created/updated/deleted | Cloud 3 |
| STO-01..10 | valid upload, bad type, oversize (>25/50/2 MB), missing file, unauthorised upload/download, signed URL valid/expired/tampered, delete permission, path convention `<project_id>/…` | Cloud 3 + real Storage |
| RLS-LIVE | re-run `qa:db` and Cloud 2's SQL on real local Supabase (Option B) | Docker + CLI |
| E2E | `qa:e2e` at 375/390/768/1366/1920 | machine with Playwright browser |
| A11Y | axe-core scan, keyboard walkthrough, screen reader spot-check | browser |
| PERF | Lighthouse, bundle size, dev startup | browser |
| RATE | auth/RPC rate limits | deployed env |

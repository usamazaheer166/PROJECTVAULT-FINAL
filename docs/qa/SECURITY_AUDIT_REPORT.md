# ProjectVault — SECURITY_AUDIT_REPORT.md (Cloud 4)

Method: defensive, non-destructive. Source review, `qa/security/static-audit.mjs`, live header/route checks against a local `next start`, `npm audit --omit=dev`, SQL catalog + negative RLS tests on PGlite. No third-party systems touched, no credentials used. **No finding has been fixed; none can be marked "fixed".**

Limits: Supabase Auth, Storage API and API routes do not exist yet, so authentication, session, CSRF, rate limiting and signed URLs are **BLOCKED** (not "passed"). DB tests ran on PGlite with a mock `auth`/`storage` layer, not real Supabase.

## Findings

| ID | Severity | Affected | Finding | Verification | Status |
|---|---|---|---|---|---|
| SEC-001 | **High** now (becomes **Critical** when real data is wired) | `app/{student,supervisor,admin}/layout.js`; no `proxy.js`/`middleware.js` | No server-side route protection: any anonymous visitor can open `/admin/users`, `/admin/dashboard`, etc. | Executed: `qa:smoke` got HTTP 200 for 4 dashboard URLs; static-audit S10/S11 | Open — Cloud 2 |
| SEC-002 | Medium | `next.config.mjs` | No security headers: no CSP, X-Frame-Options/frame-ancestors, X-Content-Type-Options, Referrer-Policy | Executed: live response headers (smoke H1–H4) | Open |
| SEC-003 | Low | Next.js server | `X-Powered-By: Next.js` disclosed | Executed (smoke H5) | Open (`poweredByHeader:false`) |
| SEC-004 | Medium | Sign-out | Sign out does not invalidate any session (link only) | Source read | Open — pending auth |
| SEC-005 | Low (suspected) | `supabase/config.toml` | No `minimum_password_length`; default may be 6 vs UI 8 | Not verified on real project | Unverified |
| SEC-006 | Low | RPC `find_student_by_registration` | Exact-match lookup returns a classmate's name; registration numbers are guessable (`CS-22-041`), and no rate limit exists at DB level. Mitigated: same-department, active students only | Source read | Open — add rate limiting in API layer |
| SEC-007 | Informational | `avatars` bucket | "Private" bucket but any authenticated user can read any avatar (intended per policy comment) | Source read (027) | Accepted design — confirm |
| SEC-008 | Informational | `FileUpload.jsx` | Type check is extension-only; a renamed file passes. Storage allow-list (MIME) helps but Storage MIME is client-declared too; re-validate server-side (magic bytes) | Executed unit test | Open — Cloud 3 |
| SEC-009 | Informational | Admin bootstrap | First admin is a manual SQL step (DATABASE_SECURITY.md, item 5 of the auth notes) — document who performs it | Doc | Accepted |
| SEC-010 | Informational | Dependencies | `npm audit --omit=dev`: 0 vulnerabilities (dev tooling not separately audited) | Executed | Pass |

## Checked and found sound (evidence in tests)
- No `dangerouslySetInnerHTML`, `eval`, `innerHTML`, localStorage/sessionStorage, secrets, `process.env`, native alert/confirm (S01–S06); contact form renders `<img onerror>` input as text.
- Register form has no role field; DB ignores signup metadata for role.
- DB: all 16 public tables have RLS (QA-DB-01); `anon` has zero table privileges and cannot EXECUTE any public function (02, 04); only the 6 documented RPCs are executable by `authenticated` (05); scheduled-job functions are service-role only (06, 13); all SECURITY DEFINER functions pin `search_path` (03); no public buckets (07); students cannot self-promote by RPC or column UPDATE (10–12), forge notifications (14), write audit logs (15), modify/delete other teams' projects (16–17) or read their documents/storage objects (18–19). Plus Cloud 2's own 331 assertions re-run green.

## Required remediation (priority)
1. SEC-001: add `proxy.js` (Next 16) that verifies the Supabase session with `auth.getUser()` (not `getSession()`), maps `profiles.role` → allowed prefix, **and** re-check in server layouts/route handlers; RLS remains the real boundary.
2. SEC-002/003: add `headers()` in `next.config.mjs`; `poweredByHeader:false`.
3. SEC-004: call `supabase.auth.signOut()` then redirect.
4. Run the BLOCKED security tests listed in CLOUD5_INTEGRATION_TEST_GUIDE.md on a real Supabase test project.

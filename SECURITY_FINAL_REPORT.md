# ProjectVault — Final Security Audit Report

> **Verification Scope:** Static security audit (`qa:audit`), auth & backend unit/HTTP security suites (`test:auth`, `test:backend`), PostgreSQL RLS & grant introspection on PGlite (`test:db`, `qa:db`), and live HTTP smoke checks against a local production server. **No live hosted Supabase penetration test was performed** because real Supabase credentials were not supplied in this workspace.

---

## 1. Security Controls Verified

| Control | Implementation | Verification |
|---|---|---|
| **Authentication & Session Cookies** | Supabase SSR (`@supabase/ssr`), server-side `getUser()` verification, Next.js 16 `proxy.js` session refresh + first-line redirects, `requireRole()` in every role layout | `test:auth` (28/28), `qa:smoke` |
| **Role-Based Access Control (3 Roles)** | Canonical DB roles `admin`, `worker`, `user` enforced in layouts, API route `roles` guards, services, and PostgreSQL RLS policies. Client-supplied roles and user IDs are rejected (`422` mass-assignment guard). | `test:backend` (138/138), `qa:db` (21/21) |
| **Suspended / Deactivated Account Blocking** | Inactive profiles are rejected at sign-in (`403`/sign-out) and on every subsequent API request (`lib/server/auth.js` + migrations 036–037). | `test:auth`, `test:db` |
| **Row Level Security (RLS)** | Enabled on **all 17 public tables**. `anon` holds **zero** table or function privileges. Every `SECURITY DEFINER` function pins `search_path`. | `test:db` (476/476), `qa:db` (21/21) |
| **CSRF Protection** | `lib/server/csrf.js` enforces strict `Origin` / `Sec-Fetch-Site` checks on all `POST`, `PUT`, `PATCH`, `DELETE` Route Handlers; rejects look-alike origins (`403 CSRF_ORIGIN_MISMATCH`) and missing headers (`403 CSRF_ORIGIN_REQUIRED`). | `tests/backend/csrf.test.js`, `qa:smoke` |
| **Service-Role Isolation** | `SUPABASE_SERVICE_ROLE_KEY` is isolated strictly in server-only modules (`lib/supabase/admin.js`, `public-stats.service.js`, `contact.service.js`, `cron.service.js`). Automated tests & `qa:audit` S02 fail if any client module imports server/admin/Supabase clients. | `qa:audit` (14/14), `no-mock-data.test.js` |
| **Zero Token Storage in Browser Storage** | No `localStorage` or `sessionStorage` anywhere in `app/`, `components/`, or `lib/`. Non-sensitive theme preference uses a `SameSite=Lax` cookie (`pv_theme`). | `qa:audit` S03 |
| **Private File Storage & Magic-Byte Validation** | Both `project-documents` and `project-submissions` buckets are private. Downloads use 60-second session-scoped signed URLs. Direct uploads (≤4 MB) and signed uploads (>4 MB) both enforce filename sanitization, extension allow-list (`.mp4` fixed in `MIME_BY_EXT` for submissions only), MIME match, size cap, and leading magic-byte inspection with automatic orphan removal on mismatch. | `tests/backend/documents.test.js`, `test:db` |
| **Public Contact Form Protection** | `POST /api/contact` enforces same-origin CSRF, strict field length/email validation, 5 requests / 10 min per-IP rate limiting, and fixed-column server-side insert into `contact_messages`. Reading/triaging requires `admin` role + RLS. | `routes.test.js`, `07_contact_messages.sql`, `qa:smoke` |
| **Enumeration Prevention** | Student teammate lookups (`find_student_by_email` / `find_student_by_registration`) return one identical `404 STUDENT_NOT_ELIGIBLE` message for not-found, inactive, cross-department, or self; rate-limited to 15 / 10 min. Registration and password reset return neutral responses. | `test:auth`, `test:backend` |
| **Security Headers** | `next.config.mjs` sets `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Strict-Transport-Security`, and disables `X-Powered-By`. | `qa:audit` S12–S13, `qa:smoke` |
| **XSS & Native Dialog Prevention** | Zero `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function`, `document.write`, or native `alert`/`confirm`/`prompt`. | `qa:audit` S01, S04 |

---

## 2. Residual & Open Security Risks (Documented)

1. **Hosted Supabase Verification Pending (`BLOCKED`)**: All RLS and Auth checks ran on PGlite and mocks; verify live hosted RLS, Auth rate limits, password minimum (8), email confirmation, and Storage policies after provisioning Supabase.
2. **Per-Instance In-Memory Rate Limiter**: `lib/server/rate-limit.js` is effective per serverless instance; for high-scale Vercel production deployments, layer Vercel Firewall rules or Upstash Redis.
3. **CSP `script-src 'unsafe-inline'`**: Retained for Next.js App Router inline bootstrap scripts; upgrade to per-request nonce CSP in `proxy.js` if strict CSP Level 3 is required.
4. **No Antivirus Scanning**: Uploaded binaries undergo magic-byte and size checks, not malware/antivirus scanning.
5. **Public Contact Spam Filtering**: Protected by same-origin CSRF and IP rate limiting; consider adding a turnstile/human-verification challenge only if public spam becomes an operational issue.

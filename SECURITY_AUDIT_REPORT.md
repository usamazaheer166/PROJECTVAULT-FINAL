# ProjectVault — Independent Security Audit Report

**Audit Date:** 2026-12-26 · **Target:** `04_OUTPUT/PROJECTVAULT-FINAL/`

> **Scope Transparency:** Verified via static code review, `qa:audit` (14/14), `test:auth` (28/28), `test:backend` (138/138), `tests/integration.test.mjs` (15/15 real HTTP Next.js server checks), PGlite PostgreSQL RLS/grant verification (`test:db` 476/476 + `qa:db` 21/21), `qa:smoke` (35/35), and `npm audit`. **Live hosted Supabase verification remains BLOCKED pending real Supabase credentials.**

---

## 1. Security Controls Independently Verified

| Domain | Verification Result | Evidence |
|---|---|---|
| **Authentication & Session Handling** | **PASS** | `proxy.js` refreshes tokens via `@supabase/ssr` `getClaims()`; API handlers verify via `auth.getUser()`; suspended/deactivated/pending accounts and missing profiles are bounced and signed out (`test:auth`, `tests/integration.test.mjs` #5/#6/#7/#8). |
| **Role-Based Access Control (3 Roles)** | **PASS** | Canonical DB roles (`admin`, `worker`, `user`) enforced at proxy, RSC layout, API route `roles`, service layer, and PostgreSQL RLS. Cross-role access bounces with `307` over HTTP and `403` on APIs. Mass-assignment of `role` / `account_status` returns `422`. |
| **IDOR & Cross-Tenant Isolation** | **PASS (PGlite + API)** | `qa:db` probes QA-DB-16..19 verify a student cannot modify/delete another team's project or list another team's documents or storage objects. `workspace.service.js` queries exclusively with caller's cookie-scoped client. |
| **Row Level Security & Grants** | **PASS (PGlite)** | All **17 public tables** have RLS enabled; `anon` has **0** table/function grants; every `SECURITY DEFINER` function pins `search_path`; `authenticated` can execute only the 11 documented RPCs. |
| **Service-Role & Secret Isolation** | **PASS** | `SUPABASE_SERVICE_ROLE_KEY` restricted strictly to server-only modules. `tests/integration.test.mjs` #15 scanned every compiled `/_next/static/*.js` chunk and HTML response and confirmed zero leakage. `.env.example` contains placeholders only. |
| **Zero Browser Token Storage** | **PASS** | Zero `localStorage`/`sessionStorage` usage in `app/`, `components/`, `lib/` (`qa:audit` S03). Theme uses non-sensitive `SameSite=Lax` cookie `pv_theme`. |
| **CSRF Protection** | **PASS** | `lib/server/csrf.js` enforces `Origin` / `Sec-Fetch-Site` on all non-GET Route Handlers (`403 CSRF_ORIGIN_MISMATCH` / `CSRF_ORIGIN_REQUIRED`). Verified in `csrf.test.js` and live `qa:smoke`. |
| **Open Redirect Protection** | **PASS** | `sanitizeNext()` rejects `//evil.com`, `https://evil.com`, `/%2F%2Fevil.com` (`test:auth` #18, `tests/integration.test.mjs` #11). |
| **File Upload & Storage Security** | **PASS** | Both buckets (`project-documents`, `project-submissions`) are private; downloads use 60-second signed URLs; direct & signed uploads enforce filename sanitization, extension allow-list (`.mp4` fixed for submissions only and blocked on documents), MIME matching, size caps (`maxSizeMB={10}` fixed in proposal revision modal), and magic-byte verification with automatic orphan deletion on mismatch. |
| **HTTP Security Headers & XSS** | **PASS** | `CSP`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `HSTS` verified live; `X-Powered-By` disabled; zero `dangerouslySetInnerHTML`/`eval`/native dialogs. |

---

## 2. Dependency Vulnerability Audit (`npm audit`)

- **Production runtime dependencies (`dependencies`):** **0 vulnerabilities** (`next@16.5.3`, `react@19.3.1`, `@supabase/supabase-js`, `@supabase/ssr`, `framer-motion`, `lucide-react`, `sonner`).
- **Development-only test dependencies (`devDependencies`):** `npm audit` reported advisories in test-runner packages (`vitest@3.2.7` / `tinypool` / `@vitest/mocker` and `jsdom@26.1.0` / `parse5`). None of these packages are bundled into the Next.js production server or browser build; `jsdom` was intentionally pinned to `^26.1.0` to maintain Node `20.9+` / `22.14` compatibility (since `jsdom@31` crashes on Node `< 22.19`). Upgrading to `vitest@4.x` + `jsdom@28+` is recommended once the target environment standardizes on Node `>= 22.22`.

---

## 3. Residual Risks & Post-Launch Hardening

1. **Hosted Supabase Verification (`BLOCKED`)**: Must be verified against a live Supabase project once credentials are provided (including Auth minimum password length = 8 and email confirmation ON).
2. **Distributed Rate Limiting**: Built-in API rate limiting is per-instance in-memory; layer Vercel Firewall or Upstash Redis for high-concurrency production deployments.
3. **Nonce-Based CSP**: `script-src` retains `'unsafe-inline'` for Next.js bootstrap scripts; migrate to per-request nonces in `proxy.js` if strict CSP Level 3 is required.
4. **No Antivirus Scanning**: Uploaded files undergo magic-byte, MIME, and size validation, not malware scanning.

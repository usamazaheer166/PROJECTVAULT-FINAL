# Security Update Report (Phase 3K)

Scope: what changed in Phase 3 and what is still open. Verification is by unit tests, the static audit and a local production server **without a real Supabase backend**; no penetration test was performed.

## CSRF (was "unverified" in Phase 2)
Analysis: authentication is a Supabase session cookie. The cookie is `SameSite=Lax` (library default), which browsers do not send on cross-site `POST/PUT/PATCH/DELETE`, but Lax is not a complete defence (same-site sibling domains, older browsers, top-level navigations for GET-with-side-effects). All state changes in this app are non-GET JSON/multipart requests.
Implemented (`lib/server/csrf.js`, enforced in `lib/server/route.js` for every Route Handler except the secret-protected cron GET):
1. **Origin check** for `POST/PUT/PATCH/DELETE`: `Origin` must equal the request host (or `x-forwarded-host`, or `NEXT_PUBLIC_SITE_URL`); look-alike hosts, other ports/schemes and `Origin: null` are refused (`403 CSRF_ORIGIN_MISMATCH`).
2. No `Origin`: `Sec-Fetch-Site` must be `same-origin`/`none`; otherwise **refused** (`CSRF_ORIGIN_REQUIRED`), including non-browser clients that send neither header.
3. Handlers accept only JSON/multipart bodies (no form-encoded), so classic cross-site HTML forms cannot reach them.
Tests: `tests/backend/csrf.test.js` (8) + live check: cross-site POST → 403, Origin-less POST → 403, same-origin → proceeds. Server Actions use Next's own origin verification (framework behaviour, not re-tested here).
Residual: GET handlers never mutate (cron GET requires a bearer secret). `SameSite` itself is configured by the library, not asserted by a test.

## Authentication / authorization (unchanged design, re-verified by tests)
Single cookie session (`lib/supabase/server.js`), `getUser()` verification, role from `profiles.role`, active accounts only, per-route `roles`, RLS on every table, services re-check ownership. Client-supplied roles/ids are ignored (mass-assignment tests; unknown fields rejected with 422).

## Service-role isolation
Only: `lib/supabase/admin.js` (`import "server-only"`), imported by the auth Server Actions, the register Server Component, `contact.service.js` and `cron.service.js` (lazy server-side import). New tests (`tests/backend/no-mock-data.test.js`) fail if a `"use client"` file imports the admin/server clients or `@supabase/supabase-js`, and the static audit S02 passes.

## Public endpoint: `POST /api/contact`
No session. Same-origin check, strict validation (lengths, e-mail shape), **per-IP rate limit 5 / 10 min**, insert with fixed columns only via service role; `anon` still has **zero** privileges on every table (QA-DB-02 passes with the new table). DB constraints repeat the length limits.

## Enumeration and rate limiting
- Teammate lookup: not-found / inactive / other department / self → one identical `404 STUDENT_NOT_ELIGIBLE` message for e-mail and registration-number lookups (tested); `find_student_by_*` RPCs already restrict results to eligible students; lookups limited to **15 per 10 min per user**.
- Registration: the auth module's neutral "check your email" response is retained (tested at form level).
- **Rate-limit limitation:** the limiter is an in-memory map **per server instance**. On Vercel each warm lambda has its own counters and cold starts reset them, so limits are best-effort and an attacker can exceed them by hitting multiple instances. Real enforcement needs a shared store (Vercel KV/Upstash/Supabase) or Vercel's firewall rules. Auth-attempt throttling relies on Supabase Auth's own limits (configure in the hosted project).

## Uploads
Magic-byte verification for direct **and** signed uploads (see storage report); fixed a missing mp4 signature. No antivirus.

## Headers / CSP
Unchanged from Phase 2 (CSP with `script-src 'unsafe-inline'` because of Next bootstrap scripts; frame-ancestors none, object-src none, HSTS, nosniff, referrer, permissions). A nonce-based CSP is still recommended.

## Client-side
`Modal` focus fix (accessibility), no tokens in browser storage (audit S03), strict e-mail validation shared by UI/auth/API.

## Open items
1. Everything depends on RLS in the **hosted** project: unverified until tested against real Supabase (policies are tested on PGlite only).
2. Distributed rate limiting; Supabase Auth rate-limit configuration.
3. Nonce-based CSP.
4. `GET /api/workspace` returns up to 1,000 rows per collection (RLS-scoped) in one response: acceptable now, but a server-side pagination/aggregation design is needed for large deployments.
5. Contact messages are stored as received (no spam filtering/CAPTCHA beyond rate limit).
6. No audit of Supabase project settings (password policy min 8 must be set on the hosted project; email confirmation; redirect URLs).
7. Notification and audit-log content not reviewed for sensitive data.

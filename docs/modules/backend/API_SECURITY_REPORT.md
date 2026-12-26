# API Security Report

## Controls implemented (and where)

| Requirement | Implementation |
|---|---|
| Server-side authentication | `lib/server/auth.js`: JWT verified via `supabase.auth.getUser(token)` (round-trip to Supabase Auth); every route except `/api/cron/deadlines` is wrapped by `route()` which authenticates first |
| Role-based authorization | `route({ roles })` → 403 `ROLE_NOT_ALLOWED`; role always read from `profiles.role`, never from request. Account must be `active` |
| Defence in depth | RLS + DB guard triggers remain the final authority; API pre-checks give clear errors and never widen access |
| Ownership / assignment | Not re-implemented in JS where RLS already does it; explicit checks where a clear error matters: assigned supervisor on proposal review, no self-review of submissions, evaluator-only revision, author-only feedback correction, leader/self rules for team removal |
| No service-role shortcut | Every user operation uses the caller's JWT client. Service role appears in **one** file path: `cron.service.js`, authenticated by `CRON_SECRET` (timing-safe compare), calling two fixed RPCs that only `service_role` may execute |
| Mass assignment | `validate()` rejects unknown fields (422); services copy via explicit allow-list maps; `created_by`, `submitted_by`, `supervisor_id`, `evaluator_id`, `uploaded_by`, `recipient_id` always come from the session |
| Privilege escalation | Self-update limited to `full_name/phone/avatar_url` (also column-GRANT limited in DB); role/status changes only via admin RPCs; self role/status change blocked |
| Input validation | Types, lengths, UUIDs, dates, enums from DB CHECKs, numeric ranges, pagination caps (≤100), allow-listed sort columns, search sanitisation (`, ( ) % _ * " '` stripped) before PostgREST `.or()` filters |
| SQL injection | No SQL strings are built; supabase-js/PostgREST parameterises; RPC args are typed |
| Invalid state transitions | Mirrored milestone/submission transition tables + DB triggers; proposal lifecycle by DB |
| File uploads | Extension allow-list, MIME must match extension, bucket-specific blocks (`.zip` not allowed in `project-documents`), size caps (bucket + 10 MB proposals), magic-byte check on server-side uploads, size verified against the stored object on registration, filename sanitised and path built server-side; `registerDocument` rejects traversal/foreign folders |
| Private documents | Buckets are private; downloads are 60-second signed URLs created with the **user's** session (storage RLS re-checks); `getPublicUrl` is never used |
| Orphan cleanup | Object removed if metadata insert fails or size mismatches; delete reports `STORAGE_ORPHAN` if object removal fails |
| Cache control | All responses `Cache-Control: private, no-store`, `Vary: Cookie, Authorization`, `X-Content-Type-Options: nosniff` |
| Error handling | Central mapper; SQL/constraint text and stack traces never returned; unknown errors → opaque 500 |
| Rate limiting | Fixed-window in-memory limiter: writes 120/min, sensitive (reviews, assignments, role changes, deletes, downloads) 30/min, uploads 20/min, keyed by user id (IP for unauthenticated) |
| Audit logging | DB triggers audit core tables (migration 022). The API adds structured `type:"audit"` log lines for uploads, downloads, deletes, submissions, reviews, assignments, releases (no service-role writes to `audit_logs`) |
| Safe redirects | The API never issues redirects; downloads return JSON |
| Secrets | `.env.example` has empty values; service-role key only read in `lib/server/supabase.js`; no `NEXT_PUBLIC_` secrets |

## Findings made while testing
* **Fixed:** validator flag `nullable` collided with the builder method of the same name, which made every field accept `null`. Caught by `foundation.test.js`; fixed (`allowNull`) and covered by a regression test.

## Known limitations / residual risk
1. **Rate limiting is per serverless instance** (in-memory). It slows abuse but is not a global limit. Use Vercel KV/Upstash for a hard guarantee. Login/registration rate limiting belongs to Cloud 2/Supabase Auth.
2. **Non-atomic multi-step operations** (no RPC exists): proposal review (review row + status), submission review (+ milestone + feedback), team creation (team + leader), upload (object + metadata), document delete (row + object). Failure handling is documented per endpoint (retry-safe review, `TEAM_PARTIAL` recovery, `meta.warnings`, orphan cleanup). Recommended RPCs are listed in `API_DATABASE_DEPENDENCIES.md`.
3. **Signed-upload flow trusts the declared MIME** (only size/existence are verified server-side after upload); magic bytes are checked only on the multipart path. Bucket MIME allow-lists in Storage apply to both.
4. **No virus/malware scanning** of uploads.
5. **Error 404 vs 403:** RLS hides rows, so inaccessible resources return 404 (prevents existence leaks) — clients cannot distinguish "missing" from "not allowed".
6. **Unverified against a live database.** All RLS-dependent behaviour was reasoned from the migrations and tested only against mocks (see `API_TEST_REPORT.md`). PostgREST embed hints use default FK names (e.g. `projects_assigned_supervisor_id_fkey`); verify on first run.
7. The auth adapter's cookie fallback assumes Cloud 2 uses standard `@supabase/ssr` cookies.
8. Dependency versions in `package.json` were chosen offline and `package-lock.json` is stale — run `npm install` and `npm audit`.

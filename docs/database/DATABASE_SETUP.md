# ProjectVault — Database Setup

Everything database-related lives in `supabase/`. Nothing in this repo is deployed or pushed anywhere; no secrets are included (`.env.example` has placeholders only).

## 1. Prerequisites
Node 20+ (tests), Docker + Supabase CLI (local stack), a Supabase project (hosted). Region/plan are the owner's choice.

## 2. Run the tests first (no Docker needed)
```bash
cd supabase/tests/runner && npm install && npm test      # expect: 461 assertions, 0 failures
```

## 3. Local Supabase stack
```bash
supabase start                  # uses supabase/config.toml (only `public` is exposed; `private` must never be)
supabase db reset               # applies supabase/migrations/*.sql (37 files) then supabase/seed/*.sql if configured
supabase status                 # API URL, anon key, service_role key (local only)
```
`config.toml` local auth: sign-up on, **e-mail confirmations on**, minimum password 8 with letters+digits. Confirmation e-mails appear in the local Inbucket UI.
Optional: run the SQL tests against the real stack: load `supabase/tests/support/test_helpers.sql`, then each `supabase/tests/sql/0N_*.sql` with `psql -v ON_ERROR_STOP=1`. **Do not load `mock_supabase.sql`** (it fakes `auth`/`storage`; the real stack already has them) — the tests' `tests.as_user()` helper is designed to work with real `auth.uid()` because it sets `request.jwt.claim.sub`. This path was **not executed** here (see DATABASE_TEST_REPORT §4).

## 4. Hosted project (owner action)
1. Create the project; copy **Project URL**, **anon key** (public) and **service_role key** (secret).
2. `supabase link --project-ref <ref>` then `supabase db push` (applies migrations 001–037 in order). Or paste each file into the SQL editor in order.
3. Dashboard → *Authentication*: enable e-mail provider, **Confirm e-mail = on**, password minimum 8 with letters + digits (config.toml is local-only), set *Site URL* and *Redirect URLs* to the Vercel domain(s), configure SMTP, enable CAPTCHA/rate limits.
4. Dashboard → *Settings → API → Exposed schemas*: **`public` only**.
5. Dashboard → *Storage*: confirm buckets `avatars`, `project-documents`, `project-submissions` exist and are **private** (created by migration 026). The global upload limit must be ≥ 50 MB.
6. **Create the first admin** (trusted, owner-controlled): sign up normally, confirm the e-mail, then in the SQL editor (runs as `postgres`):
   ```sql
   update public.profiles set role = 'admin' where email = 'owner@your-university.edu';
   ```
7. Dev data (optional, never in production): `supabase/seed/01_dev_reference_data.sql` (departments incl. Data Science and Textile Engineering, an academic session). `02_dev_project_data.sql` needs real auth users and is for local demos.
8. Schedule two daily jobs with the service role: `rpc('mark_overdue_milestones')`, `rpc('notify_upcoming_milestone_deadlines', {p_days_ahead:3})` (Vercel Cron → Route Handler with `CRON_SECRET`).

## 5. Environment variables for the application (names only)
| Variable | Where | Secret? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | browser + server | no |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | browser + server | no (RLS protects data) |
| `SUPABASE_SERVICE_ROLE_KEY` | **server only** (Route Handlers, cron) | **YES** — never `NEXT_PUBLIC_`, never in client bundles, never committed |
| `CRON_SECRET` | server only | yes |

## 6. Vercel
Set the variables above in the Vercel project (Production/Preview). Add the Vercel URLs to Supabase redirect URLs. The service-role key must not be exposed to Preview deployments of untrusted forks.

## 7. Verify an installation (SQL editor, as postgres)
```sql
select count(*) from information_schema.tables where table_schema='public' and table_type='BASE TABLE';   -- 16
select count(*) from pg_policies where schemaname='public';                                                -- 46 (+ storage policies)
select proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and has_function_privilege('anon', p.oid, 'execute');                           -- must return no rows
select id, public from storage.buckets;                                                                    -- 3 rows, public = false
```

## 8. Adding migrations later
New file `supabase/migrations/<timestamp>_<name>.sql`, never edit applied ones; add a test to `supabase/tests/sql/`; `npm test`; regenerate docs (`node supabase/tests/runner/introspect.mjs && python3 docs/gen_erd.py`). **New public functions must explicitly `revoke execute … from public, anon`** (Supabase default privileges grant it).

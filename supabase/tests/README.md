# ProjectVault database tests

Plain-SQL tests (no pgTAP). Each file runs inside `begin … rollback`, builds its own fixtures, impersonates users with `tests.as_user(uuid)` (sets `request.jwt.claim.sub` + `SET LOCAL ROLE authenticated`) and reports `PASS:` notices or raises `FAIL:`.

| Path | Purpose |
|---|---|
| `sql/01_schema_and_constraints.sql` | structure, RLS coverage, FK/unique/check constraints, provisioning |
| `sql/02_lifecycle_rules.sql` | proposal/project/milestone state machines, history, reassignment, completion |
| `sql/03_rls_students.sql` | student isolation + privilege-escalation attempts |
| `sql/04_rls_supervisor_admin.sql` | supervisor scope, admin powers, audit protection, service-role jobs |
| `sql/05_documents_and_storage.sql` | document metadata, bucket config, storage policies |
| `sql/06_integration_additions.sql` | migrations 029-037: registration dept, supervisor fields, rubric scores, mp4, weights, team size, workflow RPCs, views, suspended-user isolation, new-proposal flow |
| `support/mock_supabase.sql` | **local-only** stand-in for `auth` / `storage` / API roles (never run on real Supabase) |
| `support/test_helpers.sql` | assertion + fixture helpers (schema `tests`) |
| `runner/` | Node + PGlite runner (own `package.json`; not part of the Next.js app) |
| `TEST_REPORT.md` | result of the last run |

## Option A — no Docker (PGlite, what produced TEST_REPORT.md)
```bash
cd supabase/tests/runner
npm install
npm test          # migrations -> tests -> seed checks; exit code 1 on failure
```

## Option B — real local Supabase (Docker + CLI)
```bash
supabase start && supabase db reset
psql "$(supabase status -o env | grep DB_URL | cut -d= -f2- | tr -d '"')" \
  -f supabase/tests/support/test_helpers.sql \
  -v ON_ERROR_STOP=1 -f supabase/tests/sql/01_schema_and_constraints.sql   # repeat per file
```
Do **not** load `mock_supabase.sql` there (the real schemas exist). Option B has not been run by the author; if a test relies on a mock detail (e.g. `storage.objects` columns) adjust it and report back. Never run these tests against production: `test_helpers.sql` creates a `tests` schema and fixtures use `@test.local` users (rolled back).

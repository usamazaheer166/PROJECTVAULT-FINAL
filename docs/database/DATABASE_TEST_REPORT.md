# ProjectVault — Database Test Report

Run: 2026-12-18 · Engine: **PGlite 0.6.3** (PostgreSQL compiled to WASM, in-memory) on Node 22 · Command: `cd supabase/tests/runner && npm install && npm test` · Exit code 0.

## 1. Result summary

| Item | Result |
|---|---|
| Migrations applied on a clean database, in order | **37 / 37 succeeded** (28 original + 9 new: 029–037) |
| Original assertions (files 01–05 + seed check 02) | **331 / 331 pass** — reproduced, not copied from the previous report |
| New assertions (`06_integration_additions.sql`) | **130 pass, 0 fail** |
| **Total** | **461 assertions pass, 0 fail** |
| Seed scripts | `01_dev_reference_data.sql` idempotent (run twice) ✔; `02_dev_project_data.sql` with throw-away auth users, rolled back ✔ (8 assertions) |

| File | Assertions | Result |
|---|---|---|
| `01_schema_and_constraints.sql` | 78 | PASS |
| `02_lifecycle_rules.sql` | 42 | PASS |
| `03_rls_students.sql` | 88 | PASS |
| `04_rls_supervisor_admin.sql` | 74 | PASS |
| `05_documents_and_storage.sql` | 41 | PASS |
| `06_integration_additions.sql` ⚑ | 130 | PASS |
| seed check (`02_dev_project_data.sql`) | 8 | PASS |
| **Total** | **461** | |

The 331-assertion baseline was re-run on the original 28 migrations first (all green) before any change; after the new migrations it is still 331 / 331, i.e. no regression and no existing test was deleted or weakened.

## 2. What the new file `06_integration_additions.sql` covers

* **029** registration metadata: valid department applied; garbage / unknown / inactive department ignored; `role: admin` in metadata ignored.
* **030** supervisor fields: column grant blocks self-edit; `admin_update_supervisor_details` allowed for admin only, denied for worker, student and anon; student target rejected; capacity range.
* **031** `criteria_scores`: Σ ≠ marks rejected, non-numeric value rejected, non-object rejected, valid rubric accepted, immutable after insert, hidden from students until release, visible after release.
* **032** mp4: accepted in `project-submissions`, refused in `project-documents`, bucket MIME lists, executables still refused.
* **033** weights: total exactly 100 accepted, >100 rejected; team size: 4th member accepted, 5th rejected, freeing a slot works, reactivation above the limit rejected.
* **034** RPCs: `create_team` (success, trimmed name, leader row, duplicate, non-student, anon, no-department), `find_student_by_email` (case/trim, self, supervisor target, wildcard, other department, non-student caller, anon), `review_proposal` (unassigned supervisor, student, anon, admin; missing comment; unknown decision; atomicity — failed attempts leave no review row; full revise-resubmit-approve cycle with `ui_status` checks), `review_submission` (student/admin/anon/unassigned supervisor denied; feedback required; milestone follows; feedback row created; student sees it; resubmission and approval).
* **035** views: student/supervisor/admin scoping, no cross-team activity leak, weighted progress = 30 for weight 60 × 50 %, `is_delayed`, supervisor load counts, anon denied on all views.
* **036/037** suspended users: probe across 14 tables/views, `storage.objects`, and `create_team`; reactivation restores access.
* **Frontend flow**: draft proposal → upload to a *draft* project → `documents` row → submit → `ui_status='pending'`.
* **Structural**: `anon` can execute **no** function in `public`/`private`; the three workflow RPCs are SECURITY INVOKER.

## 3. Defects found by testing (details in CHANGELOG)

1. Suspended users kept read access to teammates'/supervisor's profile rows → fixed in **036**.
2. Suspended users kept read access to their notification feed → fixed in **037**.
(Initial failures of file 06 during development — wrong RPC argument list, missing storage object before metadata insert, an array-membership syntax — were mistakes in the new test code, not product defects, and were corrected in the test.)

## 4. Not executed / not verified

| Not done | Why |
|---|---|
| Any test on a **real Supabase** stack (local CLI or hosted) | No Docker / Supabase CLI / `psql` in this environment |
| Real **GoTrue** (JWT issuance, e-mail confirmation, bans) | Auth is a mock `auth.users` + `auth.uid()` |
| Real **Storage API** (upload, signed URLs, `owner_id` population, its own policy order) | `storage.objects` / `storage.buckets` are mocks; policies are evaluated by plain SQL inserts |
| PostgREST (column privilege errors surface as HTTP 403/42501 as modelled; JSON error shape untested) | not present |
| pgTAP, load/performance, index usage (`EXPLAIN`), concurrency of the new row-lock triggers under real parallel sessions | single-session PGlite |
| Supabase default-privilege behaviour on real projects (new functions open to `anon`) | migrations revoke explicitly, but the real default-ACL path is untested |
| Next.js frontend build/lint (frontend untouched; not part of this work) | out of scope |

## 5. Mocked behaviour (`supabase/tests/support/mock_supabase.sql`)
Roles `anon` / `authenticated` / `service_role`, schema `auth` (`users`, `uid()` from `request.jwt.claim.sub`), schema `storage` (`buckets`, `objects`, RLS enabled). **Never run this file on real Supabase.**

## 6. How to re-run
```bash
cd supabase/tests/runner
npm install
npm test                 # migrations → tests → seed; exit 1 on any failure
node introspect.mjs      # regenerates the schema JSON used for DATABASE_ERD.md
```

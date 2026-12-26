# ProjectVault — Database Handoff (audited & finalized)

Audience: the integration agent and the auth (Cloud 2), API (Cloud 3) and QA (Cloud 4) agents. Everything here describes the **actual** SQL in `supabase/migrations/` (37 files). Read this first, then the contract for your area.

| Document | Use it for |
|---|---|
| **DATABASE_HANDOFF.md** (this) | overview, statuses, lifecycle, storage, limitations |
| DATABASE_ERD.md | Mermaid ER diagram, every table/column/FK/constraint (generated from the schema) |
| DATABASE_FUNCTION_CONTRACT.md | every public RPC: args, returns, roles, errors, examples |
| AUTH_INTEGRATION_CONTRACT.md | sign-up/login/roles/sessions/profile provisioning |
| API_DATABASE_CONTRACT.md | domain-by-domain API ↔ table/RPC mapping |
| FRONTEND_DATABASE_COMPATIBILITY.md | form-by-form and dashboard-by-dashboard mapping, status mapping, open gaps |
| DATABASE_SECURITY.md | threat model, permission matrix, RLS summary, boundary tests, limitations |
| DATABASE_TEST_REPORT.md | what was run, results, what was **not** run |
| DATABASE_SETUP.md | local / hosted / Vercel setup |
| ../CHANGELOG.md | every change with its reason |

## 1. Verified inventory (final schema)

| Component | Count / state |
|---|---|
| Tables (`public`) | **16** (departments, academic_sessions, profiles, teams, team_members, projects, proposal_revisions, proposal_reviews, supervisor_assignments, milestones, submissions, documents, feedback, evaluations, notifications, audit_logs) — all with RLS enabled and ≥ 1 policy |
| Views | 4: `v_project_final_marks` (028), `v_project_overview`, `v_project_activity`, `v_supervisor_load` (035) — all `security_invoker` |
| Migrations | **37** (001–028 original, unchanged; 029–037 new) |
| Constraints | 16 PK · 46 FK · 12 UNIQUE · 86 CHECK (+ partial unique indexes) |
| Indexes | 83 |
| RLS policies | 46 on `public` tables + 7 on `storage.objects` |
| Functions | 13 public RPCs · 76 private (helpers + triggers) |
| Triggers | 45 (name/timing groups) |
| Storage buckets | `avatars` (2 MB), `project-documents` (25 MB), `project-submissions` (50 MB, + zip + mp4) — all private |
| Seed | `seed/01_dev_reference_data.sql` (6 departments incl. Data Science, Textile Engineering; sessions), `02_dev_project_data.sql` (manual) |
| Tests | 461 assertions, 0 failures (PGlite + mocked Supabase auth/storage) — **not** run on a real Supabase stack |

Everything in the original 28-migration foundation was found consistent with the frontend ZIP in its core design (roles, lifecycle, RLS, storage). The audit found **9 concrete defects/gaps**, all fixed by *new* migrations (§2).

## 2. What changed (details in CHANGELOG.md)

| # | Migration | Reason |
|---|---|---|
| 029 | `profile_provisioning_department` | register form's department could not be stored → students could not create teams |
| 030 | `supervisor_profile_fields` | admin "Add supervisor" + load bars need `designation`, `expertise`, `supervision_capacity` |
| 031 | `evaluation_criteria_scores` | six-criterion rubric could not be stored |
| 032 | `allow_mp4_submissions` | UI accepts `.mp4`; DB/Storage rejected `video/mp4` |
| 033 | `milestone_weight_and_team_size` | milestone weight missing; team-size-4 rule existed only in the UI |
| 034 | `workflow_rpcs` | atomic `create_team`, `review_proposal`, `review_submission`; `find_student_by_email` (UI invites by e-mail) |
| 035 | `dashboard_views` | derived UI values (status, progress, delayed, activity feed, supervisor load) |
| 036 | `suspended_users_profile_visibility` | **security**: suspended users could read teammates'/supervisor's profiles |
| 037 | `suspended_users_notifications` | **security**: suspended users could read their notification feed |
Also: `config.toml` password policy, `.env.example` gained `CRON_SECRET`, dev seed gained two departments the UI lists.

## 3. Roles (never rename)
| DB value | Meaning | UI label |
|---|---|---|
| `admin` | administrator | Administrator |
| `worker` | project supervisor | Supervisor |
| `user` | student | Student |
`CHECK (role in ('admin','worker','user'))`. Role comes from `profiles.role` for an **active** account (`private.app_role()`); JWT claims/metadata are never trusted.

## 4. Status values and lifecycle

| Column | Values |
|---|---|
| `profiles.account_status` | `active`, `pending`, `suspended`, `deactivated` (only `active` has access) |
| `departments.status` | `active`, `inactive` |
| `academic_sessions.status` | `upcoming`, `current` (max one), `completed`, `archived` |
| `teams.status` | `forming`, `active`, `locked`, `disbanded` |
| `team_members.status` / `member_role` | `active`, `left`, `removed` / `leader`, `member` |
| `projects.proposal_status` | `draft`, `submitted`, `under_review`, `approved`, `rejected`, `revision_requested` |
| `projects.project_status` | `draft`, `pending_review`, `approved`, `rejected`, `in_progress`, `under_review`, `completed`, `cancelled` |
| `projects.priority` | `low`, `medium`, `high` |
| `proposal_reviews.review_status` | `under_review`, `approved`, `rejected`, `revision_requested` |
| `supervisor_assignments.assignment_status` | `active`, `completed`, `reassigned`, `revoked` |
| `milestones.milestone_status` | `pending`, `in_progress`, `submitted`, `under_review`, `approved`, `revision_requested`, `overdue`, `completed` |
| `submissions.submission_type` / `submission_status` | `milestone`, `final_project`, `proposal`, `other` / `submitted`, `under_review`, `approved`, `rejected`, `revision_requested` |
| `documents.document_category` | `proposal`, `milestone_report`, `final_report`, `source_code`, `presentation`, `supporting`, `other` |
| `feedback.feedback_type` | `general`, `milestone`, `submission`, `revision_request`, `approval`, `final` |
| `evaluations.evaluation_type` | `milestone`, `final` |
| `notifications.notification_type` | `project_update`, `proposal_decision`, `supervisor_feedback`, `milestone_deadline`, `submission_update`, `evaluation`, `assignment`, `system` |

```
proposal_status:  draft ─submit→ submitted ─→ under_review ─→ approved | rejected | revision_requested
                  submitted ─→ approved | rejected | revision_requested        revision_requested ─submit→ submitted
project_status (derived during the proposal phase):
                  draft ⇄ pending_review → approved | rejected        (revision_requested ⇒ project_status = draft; verified)
project_status (set directly afterwards):
                  approved → in_progress ⇄ under_review → completed   (any open state → cancelled)
```
Rules: a decision needs a matching `proposal_reviews` row for the *current revision* written by the same user · `in_progress` needs an assigned supervisor · `completed` needs a current final evaluation · terminal: `rejected`, `cancelled`, `completed`.
Milestones: `pending→in_progress|submitted`, `in_progress→submitted`, `submitted→under_review|approved|revision_requested`, `under_review→approved|revision_requested`, `revision_requested→in_progress|submitted`, `approved→completed|revision_requested`, `overdue→in_progress|submitted`; `overdue` is set only by the cron RPC; `completed` forces 100 % and freezes the row.
The UI vocabulary differs; mapping in FRONTEND_DATABASE_COMPATIBILITY.md §3 (`v_project_overview.ui_status` does it for projects).

## 5. Defence in depth
RLS (which rows) → column GRANTs (which columns) → guard triggers (which transitions/who) → CHECK/FK/UNIQUE (what is valid). Audit rows (`audit_logs`) are immutable for everyone and carry the real actor (NULL for service-role/SQL-editor changes).
Key constraints: one live project per team · one active leader per team · one active team per student per session · one active supervisor per project · one current evaluation per (project, target, evaluator) · composite FKs keep project/team/department/session consistent · **max 4 active team members ⚑** · **Σ milestone weights ≤ 100 % per project ⚑**.

## 6. Storage contract
| Bucket | Limit / MIME | Path | Who uploads | Delete |
|---|---|---|---|---|
| `project-documents` | 25 MB; pdf, doc(x), ppt(x), xls(x), txt, png, jpeg | `<project_id>/general/<file>` | admin, assigned supervisor, active member, project open | admin, or uploader (project open) |
| `project-submissions` | 50 MB; same + zip + **mp4** | `<project_id>/<submission_id>/<file>` | admin, assigned supervisor, active member **while the submission is still `submitted`** | admin, or uploader while unreviewed |
| `avatars` | 2 MB; png, jpeg, webp | `<user_id>/<file>` | owner | owner |
Rules: private buckets only; **upload first, then insert the `documents` row** (trigger checks the object exists and `file_path` matches the convention, `bucket_name='project-submissions'` ⇔ `submission_id` set); downloads via **signed URLs** created by the user client; no overwrite (no UPDATE policy); delete the row **and** the object.

## 7. Integration checklist per agent
* **Cloud 2 (auth)** — AUTH_INTEGRATION_CONTRACT.md. Do not create profiles, do not send a role, read `profiles` after login, use `getUser()`, call `admin_*` RPCs with the admin's session.
* **Cloud 3 (API)** — API_DATABASE_CONTRACT.md + DATABASE_FUNCTION_CONTRACT.md. Prefer direct queries under RLS; use the RPCs for atomic flows; map SQLSTATE → HTTP; request `.select()` on writes.
* **Cloud 4 (QA)** — DATABASE_SECURITY.md §9 matrix and `supabase/tests/sql/06_*.sql` as the model for negative tests; run `npm test` in `supabase/tests/runner`.
* **Integration agent** — apply migrations 001–037, set the first admin (DATABASE_SETUP §4.6), then wire `lib/data.js` selectors to the API per FRONTEND_HANDOFF §6.

## 8. Known limitations
1. **Nothing was run on a real Supabase stack** (no Docker/CLI here). PGlite + mocks only; real Storage/GoTrue/PostgREST behaviour is unverified (DATABASE_TEST_REPORT §4). Run `supabase db reset` and the SQL tests locally first.
2. `released_to_students` (default `false`) keeps marks hidden until released. Flip the default if immediate visibility is wanted.
3. A student with team history cannot be re-roled; a supervisor with active assignments cannot be demoted.
4. `supervision_capacity` is advisory (not enforced by `assign_supervisor`).
5. Overdue/deadline notifications need an external scheduler.
6. Assignments stay `active` after completion so the supervisor can still write corrections; admins may mark them `completed`.
7. **L7 — upload ordering:** a submission must exist before its files can be uploaded, and creating it moves the milestone to `submitted`. If every upload then fails, the submission has no files and the student cannot resubmit until a supervisor/admin sets the milestone back to `revision_requested`. Mitigate in the API: validate files first, upload, and on total failure ask a supervisor/admin to reopen (a `withdraw_submission` RPC could be added later).
8. `milestone_number` is client-supplied (max+1); concurrent creates may collide (`23505`) → retry.
9. Contact form has no table (deliberate; see compat O1).
10. Documents ↔ objects consistency is one-way (metadata requires an object; deleting an object does not delete the row).
11. Rows of `audit_logs` cannot be purged without a migration that drops the immutability trigger.
12. `profiles.phone` / `registration_number` are visible to teammates/supervisors who can see the row — select only needed columns.
13. Realtime publications, pg_cron jobs, Auth e-mail templates and rate limiting are not configured.
14. `supabase/tests/runner` is a self-contained dev tool (own `package.json`); the legacy Next.js files at the repository root (`app/`, `components/`, `lib/`, `package.json`) are the **older** landing-page frontend shipped inside the database ZIP — they were left untouched and are **not** the application; the Cloud 1 frontend ZIP is the source of truth.

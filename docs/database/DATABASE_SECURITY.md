# ProjectVault — Database Security

Scope: the Supabase/PostgreSQL layer (schema, RLS, functions, triggers, Storage policies).
Authentication flows and API route guards belong to the auth and API agents, but this document lists what they must do for the model to hold. Updated for migrations 029–037 (see §8–§10).

## 1. Threat considerations

| # | Threat | Mitigation in the database |
|---|---|---|
| T1 | Student edits their own `role` (privilege escalation) | Column-level `UPDATE` grant on `profiles` is limited to `full_name, phone, avatar_url`; guard trigger `guard_profile_update` rejects any change to `role / account_status / email / department_id / registration_number` from a client session; role is never read from auth metadata (`handle_new_user` hard-codes `user`). Roles change only through `admin_set_user_role()` (admin-checked, cannot target self) or the service role. |
| T2 | Client sends someone else's id (`created_by`, `submitted_by`, `reviewer_id`, `evaluator_id`, `supervisor_id`, `assigned_by`) | Every INSERT policy pins the field to `auth.uid()`. Reviewer on a submission is set by trigger from `auth.uid()`. |
| T3 | Student approves own proposal / assigns self a supervisor | Proposal decisions need an admin or the *active* supervisor, **and** a matching `proposal_reviews` row written by that same user. `assigned_supervisor_id` can only mirror the active `supervisor_assignments` row; assignments are admin-only (`assign_supervisor()`). |
| T4 | Reading another team's / unassigned projects | All project-scoped tables are filtered through `private.can_read_project()` (admin, team member, or the assigned supervisor). Removed members and reassigned/revoked supervisors lose access. |
| T5 | Team-membership manipulation to gain access | Inserts into `team_members`: only admin, the team creator bootstrapping themselves as the *first* leader of an *empty* team, or the active leader adding plain members. Students cannot add themselves to existing teams. Role changes only via `transfer_team_leadership()`. One active team per student per session; one active leader per team. |
| T6 | Tampering with history (reviews, submissions, feedback, marks, audit) | Append-only tables have no UPDATE/DELETE privilege for clients; guard triggers freeze content; `audit_logs` additionally blocks UPDATE/DELETE/TRUNCATE for **everyone** (including superuser sessions) via trigger. |
| T7 | Forged notifications / phishing text | Clients have no INSERT privilege on `notifications`; recipients can only flip `is_read/read_at` or delete their own rows. |
| T8 | RLS recursion / policy bypass via helper functions | Helpers are `SECURITY DEFINER`, `STABLE`, `SET search_path = ''`, fully schema-qualified, take no "who am I" parameter, and live in the non-exposed `private` schema. |
| T9 | Function execution by `anon` / unintended callers | `EXECUTE` revoked from `PUBLIC`/`anon` on all functions; public RPCs granted only to `authenticated` (cron jobs only to `service_role`). Notification fan-out helpers are not executable by `authenticated`. |
| T10 | Overwriting / enumerating / cross-project file access in Storage | Private buckets; path-based policies derive the project from the first path segment and re-check project access; no UPDATE policy on project buckets (no overwrite); MIME + size limits on buckets; `documents` rows must match the path convention and point at an existing object. |
| T11 | Students deleting evidence after review | Students can add/delete files only while the submission is still `submitted`; after review only admins can delete. |
| T12 | Marks leaking before release / editing marks | `released_to_students` defaults to `false`; students see only *current & released* evaluations; marks are immutable (new revision instead); only the flag is updatable. |
| T13 | Secrets in logs | Audit snapshots a fixed whitelist of non-secret columns. No tokens/passwords exist in `public`. |
| T14 | Anonymous access | No table privileges for `anon`; all policies are `TO authenticated`. |
| T15 | Suspended / deactivated users | `private.app_role()` returns NULL unless `account_status = 'active'`, so every role-based policy and helper fails closed. **Migrations 036/037 close two gaps found in this audit:** profile visibility of teammates/supervisors and the notification feed no longer survive suspension. Only the user's *own* profile row (needed to show "account suspended" at login) and own membership row remain readable. |
| T16 | Fail-open on missing profile | A user without a profile (e.g. phone/anonymous sign-in without email) has `app_role() = NULL` → no access. |

## 2. How trust is determined

* **Identity** = `auth.uid()` (JWT `sub`), never a parameter.
* **Role** = `profiles.role` looked up by `private.app_role()` for an `active` account. JWT custom claims are *not* trusted for authorisation.
* **Trusted server caller** = database role `postgres`, `supabase_admin` or `service_role` (`private.is_trusted_caller()`): SQL editor, migrations, and API code using the service-role key. Guard triggers relax *authorisation* checks for these callers but **lifecycle and integrity rules still apply** (e.g. invalid status transitions fail for everyone).
* `SECURITY DEFINER` functions run as the table owner, therefore count as trusted inside guard triggers — which is why every public RPC authorises explicitly with `private.is_admin()` first.

## 3. Role permission matrix (enforced by RLS + grants + triggers)

| Resource | admin | worker (supervisor) | user (student) |
|---|---|---|---|
| departments / academic_sessions | CRUD | read active | read active |
| profiles | read all; change role/status/dept **via RPC** | read self + students/projects they supervise | read self, teammates, own supervisor; edit name/phone/avatar |
| teams | all | read teams of supervised projects | create (own dept), read own; leader renames |
| team_members | all | read (supervised teams) | read own team; leader adds/removes members; self-leave |
| projects | all | read assigned; edit planning fields; move to in_progress/under_review/completed | create draft (leader), edit while draft/revision_requested, submit |
| proposal_reviews | read/insert | read/insert for assigned projects | read |
| supervisor_assignments | read/insert/update (via RPC) | read own | read own project's |
| milestones | CRUD | create/update for assigned | read |
| submissions | read, review | read, review (status only) | create for own team, read team's |
| documents / Storage | read, upload, delete all | read, upload (assigned) | read team's, upload/delete own while submission unreviewed |
| feedback | read | create (assigned), read | read team-wide + own personal |
| evaluations | read, create, release | create (assigned), release own | read **current & released** only |
| notifications | own only (active accounts) | own only (active accounts) | own only (active accounts) |
| audit_logs | read | — | — |

## 4. RLS design summary (table by table)

All 16 tables have RLS enabled and ≥1 policy; a command without a policy is denied. (`(select auth.uid())` / `(select private.is_admin())` are used so Postgres evaluates them once per statement.)

| Table | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| departments | active rows, or admin | admin | admin | admin |
| academic_sessions | non-archived, or admin | admin | admin | admin |
| profiles | `can_view_profile(id)` (self / admin / teammate / supervisor↔student link) | *none* (auth trigger / service role) | own row; **columns limited to full_name, phone, avatar_url** | *none* |
| teams | admin / creator / member (active or left) / supervisor of its project | admin, or student creating as self in own dept, status `forming` | admin or active leader (rename only, trigger-enforced) | admin |
| team_members | admin / self / teammates / supervisor | admin; creator bootstraps as first leader of an empty team; leader adds `member` | admin / self / leader (transitions restricted by trigger) | *none* (history) |
| projects | `can_read_project` | admin, or leader as self with draft/draft/no supervisor | admin / active supervisor / leader while draft or revision_requested (columns & transitions by trigger) | admin, or leader of a never-submitted draft |
| proposal_revisions | `can_read_project` | *none* (trigger) | *none* | *none* |
| proposal_reviews | `can_read_project` | reviewer = self, and admin or active supervisor | *none* | *none* |
| supervisor_assignments | admin / supervisor / project member | admin with `assigned_by = self` | admin | *none* |
| milestones | `can_read_project` | creator = self, admin or active supervisor | admin / active supervisor | admin |
| submissions | `can_read_project` | submitter = self, status `submitted`, active team member | admin / active supervisor (status only; trigger) | *none* |
| documents | `can_read_project` | uploader = self, open project, admin / active supervisor / active member (unreviewed submission) | *none* | admin, or uploader while unreviewed |
| feedback | admin / author / supervisor (read-grade) / team member if team-wide or addressed to them | author = self and active supervisor | *none* | *none* |
| evaluations | admin / evaluator / supervisor / team member **if released and current** | evaluator = self, not pre-released, admin or active supervisor | admin or evaluator, `released_to_students` only | *none* |
| notifications | own | *none* | own; `is_read, read_at` only | own |
| audit_logs | admin | *none* | *none* (immutable trigger) | *none* (immutable trigger) |

## 5. Storage permissions

| Bucket | Public | Limit | Read | Upload | Delete | Overwrite |
|---|---|---|---|---|---|---|
| `project-documents` | no | 25 MB; pdf, doc(x), ppt(x), xls(x), txt, png, jpeg | admin, team member, assigned/completed supervisor of the project in path segment 1 | admin, active supervisor, active member — only `<project>/general/<file>` of an **open** project | admin, or uploader (open project) | none (no UPDATE policy) |
| `project-submissions` | no | 50 MB; same + zip + **mp4** (migration 032) | same | admin, active supervisor, or active member **while the submission in segment 2 is still `submitted`** | admin, or uploader while unreviewed | none |
| `avatars` | no | 2 MB; png, jpeg, webp | any authenticated user | own folder `<user_id>/…` | own folder | own folder |

Rules the API must keep: private buckets only; use **signed URLs** (`createSignedUrl`) — never public URLs; upload first, then insert the `documents` row (a trigger verifies the object exists).

## 6. Privilege-escalation protections (checklist)

1. Role/status columns unreachable by client `UPDATE` (grants + trigger + RPC-only admin path).
2. Admins cannot change their **own** role/status (prevents accidental lock-out and self-escalation loops).
3. Students with team history cannot be re-roled; supervisors with active assignments cannot be demoted (referential integrity of "students only in teams / workers only supervise").
4. `assigned_by` must be an *admin* (trigger), `supervisor_id` a *worker* (trigger), team members *students* (trigger), reviewers/evaluators admin or worker (trigger) — role rules hold even for service-role writes.
5. Sign-up metadata is ignored for roles; promotion of the first admin is a manual SQL step by the project owner.
6. `private` schema is not API-exposed (`config.toml` → `schemas = ["public"]`); never add it.
7. Service-role key bypasses RLS: keep it in server-only environment variables.

## 7. Security testing results (original suite)

Executed on PGlite (PostgreSQL compiled to WASM) with a minimal mock of Supabase's `auth`/`storage` schemas and the `anon` / `authenticated` / `service_role` roles — **not** on a hosted Supabase project. See `supabase/tests/TEST_REPORT.md` for the latest run.

Negative tests that pass (examples; all in `supabase/tests/sql/03…05`):

* student → `role='admin'` / change email, status, department, registration number: **rejected (42501)**
* student reads another team's project, team, members, submissions, feedback, milestones, reviews, documents, storage objects: **0 rows**
* student reads unreleased marks, audit logs, other users' notifications: **0 rows**
* student self-approves proposal, assigns self a supervisor, creates milestones/feedback/evaluations, posts a review: **rejected**
* student adds self to / promotes self in another team; member removes leader: **rejected / 0 rows**
* student submits into another team's project, as a teammate, or with `approved` status (status overridden to `submitted`): **rejected / normalised**
* supervisor reads/edits unassigned projects, writes feedback on them, impersonates another supervisor, self-assigns, calls admin RPCs: **rejected**
* reassigned supervisor loses all access immediately; suspended student sees nothing
* anon: every table, storage and RPC call **rejected**
* admin cannot update/delete/truncate/forge audit rows; audit rows carry the real actor
* storage: cross-project uploads, malformed paths, overwrite/rename, late uploads to reviewed submissions, deleting others' files: **rejected / 0 rows**

**Not tested here:** behaviour of the real Supabase Storage API (signed URLs, `owner_id` population), real GoTrue JWT handling, pgTAP, performance under load.


## 8. Changes in this audit (migrations 029–037) and their security impact

| Migration | Security-relevant effect |
|---|---|
| 029 | `handle_new_user` now copies `department_id` from sign-up metadata **only if** it is an active department. Role/status/registration number are still never read from metadata (test: hostile `{"role":"admin"}` + valid department → role `user`). |
| 030 | New admin-managed profile columns (`designation`, `expertise`, `supervision_capacity`) are outside the 3-column UPDATE grant **and** added to `guard_profile_update`; written only by `admin_update_supervisor_details` (admin check first). |
| 031 | `criteria_scores` is immutable like all marks (added to `guard_evaluation_update`); the CHECK (`private.criteria_scores_valid`) cannot raise on malformed JSON (guarded casts) and forces Σ = `marks_obtained`. Students see it only after release. |
| 032 | `video/mp4` allowed **only** in `project-submissions` (CHECK `documents_video_only_in_submissions` + bucket list). Executables remain refused. |
| 033 | Weight sum ≤ 100 and team size ≤ 4 enforced by SECURITY DEFINER triggers that lock the parent row (no race that lets two concurrent inserts exceed the limit). |
| 034 | `create_team`, `review_proposal`, `review_submission` are **SECURITY INVOKER**: RLS, column grants and guard triggers apply exactly as for direct writes (test asserts `prosecdef = false`). `find_student_by_email` is DEFINER but exact-match, same-department, active students only, returns id/name/reg. no. Execute revoked from `PUBLIC`/`anon` explicitly (Supabase default privileges would otherwise open new public functions to `anon`). |
| 035 | Views are `security_invoker = true`; `anon` has no grant. `v_project_activity` is built only from RLS-protected tables, so it cannot show more than the caller can already read (test: no cross-team events). |
| 036 | **Fix (information leak):** a suspended/deactivated user could still read profile rows (name, e-mail, phone, registration number) of teammates and supervisor. |
| 037 | **Fix:** a suspended/deactivated user could still read, update and delete their own notification feed (project/milestone/submission titles). |

No existing policy was weakened. Historical migrations were not edited (036/037 replace the function/policies by `CREATE OR REPLACE` / `DROP+CREATE POLICY`).

## 9. Security boundary verification matrix (executed, PGlite)

| Boundary | Where verified |
|---|---|
| **Admin** powers (RPC role/status/details, assignments, reviews, audit read) | `04_rls_supervisor_admin.sql`, `06` |
| **Worker**: assigned projects only, proposal review, milestones, submission review, feedback, evaluations | `04`, `06` (`review_proposal`, `review_submission`, weights, evaluation + release) |
| **User**: own profile/team/projects/submissions/feedback/released evaluations/notifications | `03_rls_students.sql`, `06` |
| Role escalation (profile update, metadata, RPCs) | `01` (hostile metadata), `03`, `04`, `06` (hostile metadata + department; non-admin calling every admin RPC; supervisor cannot set own capacity) |
| Unauthorized profile updates | `03` |
| Cross-student data access | `03`, `06` (`v_project_activity` shows no foreign project, `find_student_by_email` never returns other-department students) |
| Unauthorized supervisor access / unassigned supervisor | `04`, `06` (unassigned supervisor cannot even see a submission: `P0002`) |
| Unauthorized project modifications | `03`, `04` |
| Unauthorized document / storage access & operations | `05`, `06` (suspended user sees 0 storage objects; mp4 restricted to submissions bucket) |
| Evaluation leakage (marks and rubric before release) | `03`, `06` |
| Audit log manipulation | `04` (admin cannot update/delete/forge; rows carry real actor) |
| Anonymous access | `01`, `03`–`06` (no table/function/view privilege for `anon`; structural test: `anon` can execute **no** function in `public`/`private`) |
| Suspended / deactivated accounts | `04`, `06` (probe over 14 tables/views + storage + RPC; reactivation restores access) |

## 10. Known security limitations

1. All results are from PGlite with a **mock** of Supabase `auth`/`storage` and the three API roles. **Not verified on a hosted/local Supabase stack:** real GoTrue JWT handling, the real Storage API (signed URL generation, `owner_id` population, the Storage service's own policy evaluation order), PostgREST behaviour, default privileges on a real project, pgTAP.
2. Suspension is enforced at the data layer; the Auth session itself stays valid unless the auth agent also bans the Auth user.
3. Student lookup RPCs allow same-department e-mail/registration probing → rate-limit in the API.
4. `profiles.phone` / `registration_number` are visible to teammates and supervisors who can see the row; select only needed columns in the API.
5. A failed upload after `submissions` insert leaves a milestone in `submitted` with no files (needs supervisor/admin reopen) — integrity, not confidentiality.
6. `audit_logs.actor_id` is NULL for service-role / SQL-editor changes.
7. Service-role key bypasses RLS: server-only env var; never `NEXT_PUBLIC_`.
8. Rate limiting, CAPTCHA, MFA, e-mail templates, SMTP and password policy on a hosted project are outside the database.

# ProjectVault — Database Function (RPC) Contract

Source of truth: the SQL in `supabase/migrations/` (023 RPCs, 024 grants, 029/030/034 additions). Names, argument names and return types below are the real ones, confirmed by introspection of the final schema.

* Only the `public` schema is exposed by the Data API (`supabase/config.toml: schemas = ["public"]`). **`private.*` functions must never be exposed or called from application code** (they are RLS helpers and trigger functions).
* Every public RPC is `EXECUTE`-revoked from `PUBLIC` and `anon`; `anon` cannot call any function (test: `06_integration_additions.sql`, "anon can execute no function in public/private").
* Call from Next.js with `supabase.rpc('<name>', { <arg>: … })` using the **user's** session client unless the table says *service role*.
* Error mapping used by every function: `42501` forbidden → HTTP 403 · `22023` invalid argument → 400 · `23514` business rule → 422 (message is human readable) · `23505` duplicate → 409 · `P0002` not found (or not visible under RLS) → 404.

## 1. Public RPCs

| # | Function | Arguments | Returns | Security | Callable by | Since |
|---|---|---|---|---|---|---|
| 1 | `admin_set_user_role` | `p_user_id uuid, p_role text` | `profiles` row | DEFINER | admin | 023 |
| 2 | `admin_set_account_status` | `p_user_id uuid, p_status text` | `profiles` row | DEFINER | admin | 023 |
| 3 | `admin_update_profile_details` | `p_user_id uuid, p_department_id uuid, p_registration_number text` | `profiles` row | DEFINER | admin | 023 |
| 4 | `admin_update_supervisor_details` ⚑ | `p_user_id uuid, p_designation text, p_expertise text[], p_capacity integer` | `profiles` row | DEFINER | admin | 030 |
| 5 | `assign_supervisor` | `p_project_id uuid, p_supervisor_id uuid` | `supervisor_assignments` row | DEFINER | admin | 023 |
| 6 | `transfer_team_leadership` | `p_team_id uuid, p_new_leader uuid` | `void` | DEFINER | team leader, admin | 023 |
| 7 | `find_student_by_registration` | `p_registration_number text` | table `(id uuid, full_name text, registration_number text)` | DEFINER, STABLE | student, admin | 023 |
| 8 | `find_student_by_email` ⚑ | `p_email text` | table `(id uuid, full_name text, registration_number text)` | DEFINER, STABLE | student, admin | 034 |
| 9 | `create_team` ⚑ | `p_team_name text` | `teams` row | **INVOKER** | student | 034 |
| 10 | `review_proposal` ⚑ | `p_project_id uuid, p_decision text, p_comments text default null` | `projects` row | **INVOKER** | admin, assigned supervisor | 034 |
| 11 | `review_submission` ⚑ | `p_submission_id uuid, p_decision text, p_feedback text default null` | `submissions` row | **INVOKER** | assigned supervisor | 034 |
| 12 | `mark_overdue_milestones` | — | `integer` (rows changed) | DEFINER | **service role only** | 023 |
| 13 | `notify_upcoming_milestone_deadlines` | `p_days_ahead integer default 3` | `integer` (notifications sent) | DEFINER | **service role only** | 023 |

⚑ = added after the original 28 migrations. *INVOKER* functions run with the caller's rights, so RLS, column grants and guard triggers still decide everything; *DEFINER* functions authorise themselves with `private.is_admin()` etc. as their first statement.

### 1.1 `admin_set_user_role(p_user_id, p_role)`
* **Purpose** – the only way (besides the service role/SQL editor) to change `profiles.role`.
* **Authorization** – caller must be an active admin; cannot target self.
* **Errors** – `42501` not admin / own role; `22023` role not in `admin|worker|user`; `P0002` profile missing; `23514` target student already has team history ("create a new account instead") or target supervisor has active assignments.
* **Call** – `await supabase.rpc('admin_set_user_role', { p_user_id: id, p_role: 'worker' })`

### 1.2 `admin_set_account_status(p_user_id, p_status)`
* **Purpose** – activate / suspend / deactivate an account. Only `active` accounts have any access (`private.app_role()` returns NULL otherwise).
* **Authorization** – active admin; cannot target self.
* **Errors** – `42501`; `22023` status not in `active|pending|suspended|deactivated`; `P0002`.
* **Call** – `rpc('admin_set_account_status', { p_user_id, p_status: 'suspended' })`

### 1.3 `admin_update_profile_details(p_user_id, p_department_id, p_registration_number)`
* **Purpose** – set/correct a user's department and registration number (students cannot edit them).
* **Authorization** – active admin. **Errors** – `42501`, `P0002`, plus unique-violation `23505` if the registration number is taken.
* **Call** – `rpc('admin_update_profile_details', { p_user_id, p_department_id, p_registration_number: 'CS-2026-001' })`

### 1.4 `admin_update_supervisor_details(p_user_id, p_designation, p_expertise, p_capacity)` ⚑ (migration 030)
* **Purpose** – persist the admin "Add supervisor" fields `designation`, `expertise[]` and `supervision_capacity` (advisory; `assign_supervisor` does not enforce it).
* **Authorization** – active admin. Target must have role `worker` or `admin`.
* **Errors** – `42501`; `P0002` target missing or a student; `23514` capacity outside 0–50, designation > 100 chars, > 20 expertise items.
* **Call** – `rpc('admin_update_supervisor_details', { p_user_id, p_designation: 'Senior Lecturer', p_expertise: ['AI','IoT'], p_capacity: 5 })`

### 1.5 `assign_supervisor(p_project_id, p_supervisor_id)`
* **Purpose** – assign or reassign the supervisor atomically. A previous active assignment becomes `reassigned` (history kept); `projects.assigned_supervisor_id` is synced by trigger. Re-assigning the same supervisor is a no-op returning the existing row.
* **Authorization** – active admin. Supervisor must be an *active worker*; the project must not be `rejected`, `cancelled` or `completed`.
* **Errors** – `42501`; `P0002` project; `23514` from `validate_supervisor_assignment` ("supervisor must be an active worker", "cannot assign a supervisor to a <status> project").
* **Call** – `rpc('assign_supervisor', { p_project_id, p_supervisor_id })`

### 1.6 `transfer_team_leadership(p_team_id, p_new_leader)`
* **Authorization** – current active leader of the team or admin. **Errors** – `42501`; `23514` new leader is not an active member.
* **Call** – `rpc('transfer_team_leadership', { p_team_id, p_new_leader })`

### 1.7 `find_student_by_registration(p_registration_number)` / 1.8 `find_student_by_email(p_email)` ⚑
* **Purpose** – students cannot browse profiles (RLS); these return the minimum needed to invite a classmate. Exact match only (e-mail: case-insensitive, trimmed; no wildcard/LIKE), active students only, **same department as the caller** (admin: any), never the caller.
* **Returns** – 0 or 1 row `(id, full_name, registration_number)`.
* **Errors** – `42501` for supervisors/anon/suspended users.
* **Call** – `rpc('find_student_by_email', { p_email: 'ali@uni.edu' })` then insert into `team_members` with the returned `id`.
* **Enumeration note** – any student can probe whether an e-mail belongs to a same-department student. Rate-limit the Route Handler.

### 1.9 `create_team(p_team_name)` ⚑ (migration 034)
* **Purpose** – atomically `insert teams` (caller's department, the single `current` academic session, `created_by = auth.uid()`, status `forming`) **and** `insert team_members(role leader)`.
* **Authorization** – INVOKER; caller must be an active student.
* **Errors** – `42501` not a student; `23514` caller has no department yet / no current academic session / name length outside 2–120 after trim (`teams_name_check`); `23505` the caller is already in an active team this session, or the name (case-insensitive) is already used in this session.
* **Call** – `rpc('create_team', { p_team_name: 'Team Alpha' })`

### 1.10 `review_proposal(p_project_id, p_decision, p_comments)` ⚑
* **Purpose** – atomically `insert proposal_reviews` for the *current revision* and `update projects.proposal_status = p_decision`. Lifecycle triggers then derive `project_status` and notify the team.
* **`p_decision`** – `under_review | approved | rejected | revision_requested`. `p_comments` is **required** for `rejected` and `revision_requested` (table check → `23514`).
* **Authorization** – INVOKER; admin or the *active assigned* supervisor (`private.is_project_supervisor`). Anyone else gets `42501`.
* **Errors** – `22023` unknown decision; `42501`; `23514` illegal transition (`projects: invalid proposal transition a -> b`), missing comment, review not for current revision; `P0002` project not found.
* **Call** – `rpc('review_proposal', { p_project_id, p_decision: 'approved', p_comments: 'Looks good' })`
* If it fails, no review row is left behind (single transaction).

### 1.11 `review_submission(p_submission_id, p_decision, p_feedback)` ⚑
* **Purpose** – one transaction: set `submissions.submission_status`; move the linked milestone; optionally record `feedback`.

| `p_decision` | milestone becomes | feedback row `feedback_type` | feedback text |
|---|---|---|---|
| `under_review` | `under_review` | `submission` | optional |
| `approved` | `approved` | `approval` | optional |
| `revision_requested` | `revision_requested` | `revision_request` | **required** |
| `rejected` | `revision_requested` | `revision_request` | **required** |

  The milestone is only moved if it is currently `submitted` or `under_review`.
* **Authorization** – INVOKER; **assigned supervisor only**. Admins review through a direct `update submissions set submission_status=…` (RLS allows it) because `feedback` RLS permits only supervisors.
* **Errors** – `22023`; `P0002` submission not found **or not visible** (an unrelated supervisor cannot even tell it exists); `42501` caller is not the assigned supervisor; `23514` feedback missing for revision/reject, or an illegal submission transition (`submissions: invalid status transition a -> b`).
* **Call** – `rpc('review_submission', { p_submission_id, p_decision: 'revision_requested', p_feedback: 'Add use cases' })`

### 1.12 / 1.13 Scheduled jobs (service role only)
`mark_overdue_milestones()` sets `overdue` on pending/in-progress/revision-requested milestones past `due_date` of open projects and notifies; `notify_upcoming_milestone_deadlines(p_days_ahead)` notifies about deadlines within N days. Call daily from a Vercel Cron → Route Handler authenticated by a secret, using the service-role client. Execute is revoked from `authenticated`.

## 2. Private helpers (do NOT expose or call)

All in schema `private`, `SECURITY DEFINER`/`STABLE`/`search_path=''` unless noted; used inside RLS policies and triggers.

* **Identity/role**: `app_role()`, `is_admin()`, `is_worker()`, `is_student()`, `is_trusted_caller()` (INVOKER; true for `postgres`, `supabase_admin`, `service_role`), `my_department_id()`, `profile_role(uuid)`, `can_view_profile(uuid)`, `safe_uuid(text)`.
* **Project/team access**: `can_read_project`, `is_project_supervisor`, `is_project_supervisor_read`, `is_project_leader`, `is_project_member_read`, `is_active_project_member`, `is_active_team_member`, `is_team_leader`, `is_team_creator`, `is_team_member_read`, `is_team_supervisor_read`, `team_has_members`, `student_in_team`, `project_is_open`, `active_supervisor_id`, `project_state`, `project_team_student`, `milestone_status`, `submission_revisions`, `submission_accepts_documents`, `has_matching_review`, `has_current_final_evaluation`, `snapshot_proposal`.
* **Transition maps**: `proposal_transition_allowed`, `project_transition_allowed`, `milestone_transition_allowed`, `submission_transition_allowed`.
* **Storage**: `can_read_storage_object`, `can_upload_storage_object`, `can_delete_storage_object`, `storage_path_project`.
* **Rules** ⚑: `criteria_scores_valid(jsonb, numeric)` (031), `max_team_size()` = 4 (033).
* **Trigger functions**: `handle_new_user`, `sync_profile_email`, `set_updated_at`, `audit_change`, `prevent_audit_mutation`, `guard_*_update`, `validate_*`, `notify_on_*`, `on_submission_created`, `sync_project_supervisor`, `enforce_team_size` ⚑, `validate_milestone_weight` ⚑.
* `private.notify_user` / `notify_project_team` are **not** executable by `authenticated` at all.

## 3. Which mechanism to use

| Need | Mechanism |
|---|---|
| Read anything the caller may see; simple inserts/updates the policies allow (create draft project, submit proposal, create milestone, create submission, mark notification read, release evaluation) | **Direct Supabase query under RLS** (user JWT) |
| Multi-statement atomic workflows | **RPC**: `create_team`, `review_proposal`, `review_submission`, `assign_supervisor` |
| Privileged changes to role/status/department/registration/staff details | **RPC** (`admin_*`) called with an *admin's* session |
| Lookups that RLS must hide | **RPC** (`find_student_by_*`) |
| Creating Auth users, inviting supervisors, reading the public department list before login, cron jobs, custom notifications | **Trusted server-side (service-role client)** inside Route Handlers only |
| Anything in schema `private` | **Never** |

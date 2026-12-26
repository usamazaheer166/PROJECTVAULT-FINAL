# ProjectVault — API ↔ Database Integration Contract (for Cloud 3)

Specification only — no route handlers exist in this deliverable. Every table/column/RPC named here exists in `supabase/migrations/` (verified against the final schema, see DATABASE_ERD.md and DATABASE_FUNCTION_CONTRACT.md). Routes are **suggestions**, aligned with the *Proposed* endpoints in `FRONTEND_HANDOFF.md §6`.

## 0. Ground rules

1. **Two Supabase clients.** (a) *User client* (`@supabase/ssr` `createServerClient`, user's JWT): used for everything below unless stated; RLS/column grants/triggers are the authorisation. (b) *Service-role client* (server only, env `SUPABASE_SERVICE_ROLE_KEY`): only where marked **SR**.
2. Still do your own role check in each handler (defence in depth, correct HTTP codes), but never skip RLS by using the service role for ordinary reads.
3. **Empty result ≠ success for writes.** RLS-filtered `UPDATE`/`DELETE` return **0 rows and no error** → request `.select()` and treat an empty array as 403/404.
4. SQLSTATE → HTTP: `42501`→403 · `22023`→400 · `23514`→422 (message is user-readable) · `23505`→409 · `23503`→409/422 · `P0002`→404. PostgREST error `code` carries the SQLSTATE.
5. Validate every body server-side (types, lengths, enums) before calling the database; the database re-validates but its messages are technical.
6. Never trust client-sent ids for "who": `created_by`, `submitted_by`, `reviewer_id`, `evaluator_id`, `supervisor_id`, `uploaded_by` must be set from `auth.getUser()` (policies reject anything else).
7. Lists: PostgREST caps at `max_rows = 1000`; paginate with `.range()`.
8. Success response envelope is Cloud 3's choice; below, "returns" means the data to return.

Status enums (exact): see DATABASE_HANDOFF.md §4 and FRONTEND_DATABASE_COMPATIBILITY.md §3 for the UI mapping.

## A. Users and profiles

| Operation | Route | Role | Request | Database | Validation / errors | Success |
|---|---|---|---|---|---|---|
| Current profile | `GET /api/me` | any active | – | `profiles` where `id = uid` (self row is readable even if suspended) | 401 no session; if `account_status ≠ 'active'` → 403 `account_inactive` | `{id,email,full_name,role,account_status,department_id,registration_number,phone,avatar_url,designation,expertise,supervision_capacity}` |
| Update own profile | `PATCH /api/me` | any active | `full_name?, phone?, avatar_url?` | `update profiles set … where id = uid` (**only these 3 columns are granted**) | name 2–200, phone format; other keys → 400 (do not forward) | updated row |
| List users | `GET /api/users?role=&status=&q=&department=` | admin | filters | `profiles` (+`departments`); admin RLS sees all. Non-admin sees only connected people by design | 403 for non-admin | rows (map `account_status`: see compat §3) |
| Change role | `PATCH /api/users/:id/role` | admin (**admin session client, not SR**) | `{role}` | RPC `admin_set_user_role(p_user_id,p_role)` | `42501` own role / non-admin; `22023` bad role; `23514` student with team history / supervisor with active assignments | profile |
| Change status | `PATCH /api/users/:id` | admin | `{status: active\|suspended\|deactivated\|pending}` | RPC `admin_set_account_status` (+ optional Auth `ban_duration` via SR) | `42501` self | profile |
| Set department/reg. no. | `PATCH /api/users/:id/details` | admin | `{department_id, registration_number}` | RPC `admin_update_profile_details` | `23505` duplicate reg. no. | profile |
| Add supervisor | `POST /api/admin/supervisors` | admin | `fullName,email,department,designation,expertise[],capacity?` | **SR** `auth.admin.inviteUserByEmail(email,{data:{full_name,department_id}})` → admin client: `admin_set_user_role(id,'worker')` → `admin_update_supervisor_details(id,designation,expertise,capacity)` | e-mail unique; roll back (delete Auth user) if step 2/3 fails | `{id}` 201 |
| Departments (read) | `GET /api/departments` | any active | – | `departments` (active only for non-admin) | – | rows `id,department_name,department_code` |
| Departments (public, pre-login) | `GET /api/public/departments` | anon | – | **SR** `departments where status='active'`, return only `id,department_name,department_code` | cache; rate-limit | rows |

## B. Departments and academic sessions (admin)

| Operation | Route | Request | Database | Errors |
|---|---|---|---|---|
| Create department | `POST /api/departments` | `department_name, department_code, description?` | `insert departments` (admin RLS) | `23505` duplicate name/code |
| Update / deactivate | `PATCH /api/departments/:id` | `department_name?, department_code?, description?, status?` | `update departments` | 0 rows → 404/403 |
| Delete | `DELETE /api/departments/:id` | – | `delete departments` | `23503` if referenced → 409 (prefer deactivate) |
| List sessions | `GET /api/academic-sessions` | – | `academic_sessions` (non-archived for non-admin) | – |
| Create/update session | `POST` / `PATCH /api/academic-sessions[/:id]` | `session_name,start_date,end_date,status` | admin RLS | `23505` second `current` session (at most one); `23514` end ≤ start |
| Current session | `GET /api/academic-sessions/current` | – | `academic_sessions where status='current'` `.maybeSingle()` | – |

## C. Projects and proposals

| Operation | Route | Role | Request | Database | Validation / errors | Success |
|---|---|---|---|---|---|---|
| Create draft | `POST /api/projects` (multipart: fields + file) | student, **team leader** | `title, abstract, description, category, teamId`, file (.pdf/.doc/.docx ≤10 MB) | 1) read `teams` row (`department_id, academic_session_id`) 2) `insert projects(project_title, abstract, description, category, department_id, academic_session_id, team_id, created_by=uid)` 3) Storage upload `project-documents/<project_id>/general/<file>` 4) `insert documents(project_id, uploaded_by=uid, file_name, file_path, bucket_name='project-documents', file_type, mime_type, file_size, document_category='proposal')` | title 5–300 (UI ≥10), abstract ≤5000 (UI 50–600), description ≥80 (UI rule); `42501` not leader; `23505` team already has a live project; `23503/23514` team/department/session mismatch. **If steps 3–4 fail, delete the draft** (`delete projects` is allowed for the leader of a never-submitted draft) | 201 project (+ `project_code`) |
| Update proposal | `PATCH /api/projects/:id` | leader (draft / revision_requested) | `title?,abstract?,description?,category?` | `update projects set project_title, abstract, description, category` | `42501` "proposal content can only be edited by the team leader while the proposal is draft or revision_requested" | project |
| Submit proposal | `POST /api/projects/:id/submit` | leader (or admin) | – | `update projects set proposal_status='submitted'` → trigger snapshots `proposal_revisions`, sets `project_status='pending_review'`, increments `proposal_revision`, notifies admins | `23514` invalid transition (already submitted/decided) | project |
| List projects | `GET /api/projects?scope=mine\|assigned\|all&status=&category=&q=` | any | filters | `v_project_overview` joined to `projects`(+`teams`,`supervisor_assignments`); RLS scopes automatically (student=own team, supervisor=assigned, admin=all). `q` → `ilike` on `project_title`; `status` → `ui_status` | enum-check `status` | rows incl. `ui_status, progress, is_delayed` |
| Project detail | `GET /api/projects/:id` | participants/admin | – | `projects` + `teams(team_members(profiles))` + `supervisor_assignments` + `documents` + `proposal_revisions` + `proposal_reviews` | 404 when invisible (RLS) | project |
| Review proposal | `POST /api/projects/:id/review` | admin / assigned supervisor | `{decision: approve\|changes\|reject, comment}` → map to `approved\|revision_requested\|rejected` | RPC `review_proposal(p_project_id, p_decision, p_comments)` (atomic) | comment required (UI ≥10) for reject/changes; `42501`; `23514` bad transition | project |
| Mark under review | same route, `decision='under_review'` | admin/supervisor | – | same RPC | – | project |
| Approve / Reject / Request revision | same route | | | `approved` → `project_status='approved'`; `rejected` → `'rejected'`; `revision_requested` → `project_status='draft'` + `proposal_status='revision_requested'` (UI `changes_requested`) | | |
| Delivery status | `PATCH /api/projects/:id/status` | admin / assigned supervisor | `{status: in_progress\|under_review\|completed}` | `update projects set project_status` | `in_progress` needs an assigned supervisor; `completed` needs a **current final evaluation**; `23514` otherwise | project |
| Cancel | `PATCH …/status {cancelled}` | admin, or leader of a draft | | same | | |
| Planning fields | `PATCH /api/projects/:id/planning` | admin/supervisor | `priority?, start_date?, expected_completion_date?` | `update projects` | `42501` for students | project |
| Delete draft | `DELETE /api/projects/:id` | leader of never-submitted draft, admin | – | `delete projects` | 0 rows → 403 | 204 |

## D. Teams

| Operation | Route | Role | Request | Database | Errors |
|---|---|---|---|---|---|
| Create team | `POST /api/teams` | student | `{teamName}` | RPC `create_team(p_team_name)` (atomic: team + leader) | `23514` no department / no current session; `23505` already in a team this session / name taken |
| My team | `GET /api/teams/mine` | student | – | `team_members` (mine, status active) → `teams` → `team_members(profiles(full_name,email,registration_number))` + projects | – |
| Find student | `GET /api/students/lookup?email=` or `?registration=` | student | one param | RPC `find_student_by_email` / `find_student_by_registration` | rate-limit; 0 rows → 404 "no matching student in your department" |
| Add member | `POST /api/teams/:id/members` | team leader (admin) | `{memberEmail}` | lookup RPC → `insert team_members(team_id, student_id, member_role='member')` | `23514` "a team can have at most 4 active members" / different department / not a student; `23505` already in a team this session; `42501` not leader |
| Remove member | `DELETE /api/teams/:id/members/:studentId` | leader | – | `update team_members set status='removed' where team_id=… and student_id=…` (no deletes) | 0 rows → 403/404; cannot remove the leader (transfer first) |
| Leave team | `POST /api/teams/:id/leave` | member | – | `update team_members set status='left'` (self) | leader must transfer first |
| Re-invite | same as add | leader | – | `update team_members set status='active'` for a `left` row | size limit applies |
| Change leader | `POST /api/teams/:id/leader` | leader/admin | `{newLeaderId}` | RPC `transfer_team_leadership` | `23514` not an active member |
| Rename team | `PATCH /api/teams/:id` | leader | `{team_name}` | `update teams set team_name` (rename only) | `23505` |
| Team projects | `GET /api/teams/:id/projects` | participants | – | `projects where team_id` | – |

## E. Supervisor assignments

| Operation | Route | Role | Request | Database | Errors |
|---|---|---|---|---|---|
| Assign / reassign | `PUT /api/projects/:id/supervisor` | admin | `{supervisorId}` | RPC `assign_supervisor(p_project_id,p_supervisor_id)` (idempotent; previous → `reassigned`) | `23514` inactive/non-worker, closed project; `P0002` |
| Assignment history | `GET /api/projects/:id/assignments` | admin / project members | – | `supervisor_assignments where project_id order by assigned_at desc` (+`profiles`) | – |
| Supervisor load | `GET /api/admin/supervisors` | admin | – | `v_supervisor_load` (`active_projects`, `supervision_capacity`) | – |
| Bulk staged assignment (UI) | `POST /api/assignments` | admin | `[{projectId,supervisorId}]` | loop RPC; each is atomic, the batch is not → report per-item results | – |

## F. Milestones

| Operation | Route | Role | Request | Database | Errors |
|---|---|---|---|---|---|
| Create | `POST /api/projects/:id/milestones` | admin / assigned supervisor | `milestone_title, description?, due_date, weight_percentage?, start_date?` | `insert milestones(project_id, milestone_title, description, milestone_number = (max+1), start_date, due_date, weight_percentage, created_by=uid)` — `milestone_number` is **required and not auto-assigned** | `23505` number clash → recompute and retry once; `23514` weights of a project > 100 %; project must be `approved`/`in_progress`; `42501` |
| Update | `PATCH /api/milestones/:id` | admin / supervisor | `milestone_title?, description?, due_date?, weight_percentage?, completion_percentage?, milestone_status?` | `update milestones` | `23514` invalid transition (map in DATABASE_HANDOFF §4); `completed` forces 100 % and freezes the row |
| List | `GET /api/projects/:id/milestones` | participants | – | `milestones order by milestone_number` | – |
| Progress | `GET /api/projects/:id/progress` | participants | – | `v_project_overview` (`progress, milestones_total, milestones_completed, next_due_date, is_delayed`) | – |
| Update progress | `PATCH /api/milestones/:id` `{completion_percentage}` | supervisor | 0–100 | as above | `23514` |
| Submit milestone work | see G | student | | | |

Notifications for new milestones, deadlines and overdue are database-generated.

## G. Submissions

| Operation | Route | Role | Request | Database | Errors |
|---|---|---|---|---|---|
| Create | `POST /api/submissions` (multipart) | active member of the team | `milestoneId, note?, files[]` | 1) `insert submissions(project_id, milestone_id, submitted_by=uid, submission_type='milestone', title, description=note)` — **title is NOT NULL (2–200) but the UI has no title field: use `"<milestone_title> — revision <n>"` or the first file name**; status forced to `submitted`, `revision_number` auto, milestone → `submitted` by trigger 2) for each file: Storage upload `project-submissions/<project_id>/<submission_id>/<file_name>` 3) `insert documents(project_id, submission_id, uploaded_by=uid, …, bucket_name='project-submissions', document_category='milestone_report'…)` | `23514` milestone not accepting submissions (only pending / in_progress / revision_requested / overdue), project closed; `42501` not a member. **Validate files (type/size) BEFORE step 1**; if upload fails after step 1 the submission exists without files and the milestone is already `submitted` (see limitation L7) |
| History | `GET /api/submissions?projectId=&milestoneId=` | participants | – | `submissions` (+`documents`) order by `submitted_at desc`; revisions per (project, milestone, type) | – |
| Review | `POST /api/submissions/:id/review` | **assigned supervisor** | `{decision: accepted\|revision_requested, feedback}` → `approved\|revision_requested` | RPC `review_submission(p_submission_id,p_decision,p_feedback)` | `23514` feedback required for revision/reject; `P0002`; `42501` |
| Approve / Request revision / Reject / Mark under review | same | | `decision` ∈ `approved, revision_requested, rejected, under_review` | same | |
| Admin override | `PATCH /api/admin/submissions/:id` | admin | `{status}` | `update submissions set submission_status` (milestone is not moved) | `23514` |

## H. Documents and Storage

| Operation | Route | Role | Mechanism |
|---|---|---|---|
| Upload | (part of C/G) | participants | **Upload first**, then insert `documents` (a trigger verifies `storage.objects` has the file and that `file_path` = `<project_id>/general/<name>` or `<project_id>/<submission_id>/<name>`). Buckets: `project-documents` (25 MB: pdf, doc, docx, ppt, pptx, xls, xlsx, txt, png, jpeg), `project-submissions` (50 MB: same + zip + **mp4** ⚑). Re-validate type/size server-side. |
| Metadata | `GET /api/documents?projectId=&submissionId=` | participants | `documents` (RLS `can_read_project`) |
| Signed download URL | `GET /api/documents/:id/download` | participants | load `documents` row with the **user client** (404 if invisible) → `storage.from(bucket_name).createSignedUrl(file_path, 60)` with the **user client** (Storage RLS re-checks). Never public URLs. |
| Delete | `DELETE /api/documents/:id` | admin, or uploader while project open **and** submission still `submitted` | `delete documents` (user client, `.select()`), then `storage.remove([file_path])`. Both are needed: the database does not delete the object |
| Avatar | via `avatars/<uid>/<file>` | self | Storage only; store the path in `profiles.avatar_url` |

## I. Feedback

| Operation | Route | Role | Request | Database | Errors |
|---|---|---|---|---|---|
| Create | `POST /api/feedback` | **assigned supervisor** (admins cannot — RLS) | `{projectId, milestoneId?, submissionId?, studentId?, type: approval\|revision\|comment, comment}` | `insert feedback(project_id, milestone_id, submission_id, supervisor_id=uid, student_id, feedback_text, feedback_type)`; map UI `comment`→`milestone` if `milestoneId` else `general`; `revision`→`revision_request`; `approval`→`approval`. `feedback_type='milestone'` requires `milestone_id`, `'submission'` requires `submission_id` | `42501`; `23514` |
| Retrieve | `GET /api/feedback?projectId=` | participants | – | `feedback order by created_at desc` (students see team-wide rows + rows addressed to them) | – |
| History / correction | `POST /api/feedback` with `supersedes_id` | supervisor | – | feedback is append-only; a correction is a new row pointing to the old | – |

## J. Evaluations

| Operation | Route | Role | Request | Database | Errors |
|---|---|---|---|---|---|
| Create / save | `PUT /api/projects/:id/evaluation` | admin / assigned supervisor | `{scores:{problem,design,implementation,testing,documentation,presentation}, comments, status: draft\|finalized}` | `insert evaluations(project_id, evaluator_id=uid, evaluation_type='final', marks_obtained = Σ scores, total_marks = 100, criteria_scores = scores, comments)` ⚑; `released_to_students` must be `false` on insert | `23514` Σ ≠ marks / marks > total; per-criterion maxima (15/20/30/15/10/10) are an **API rule**; `42501` |
| Revise | same | | new scores | **insert again** → trigger sets `revision_number`, `supersedes_id`, `is_current` (marks are immutable) | – |
| Release marks (= UI "finalized") | `POST /api/evaluations/:id/release` | evaluator / admin | – | `update evaluations set released_to_students=true where id=…` (only this column is writable) → notification to the team | 0 rows → 403 |
| Retrieve (staff) | `GET /api/evaluations?projectId=` | admin / supervisors | – | `evaluations` | – |
| Retrieve released marks (student) | `GET /api/projects/:id/marks` | team member | – | `evaluations where project_id` (RLS: only `is_current and released_to_students`) and `v_project_final_marks` | empty = not released |

UI "draft" = a stored, **unreleased** current evaluation; UI "finalized" = released. Each "save draft" creates a new revision row (by design); the API may debounce.

## K. Notifications

| Operation | Route | Request | Database |
|---|---|---|---|
| List | `GET /api/notifications?unread=` | – | `notifications order by created_at desc` (own only; **empty for non-active accounts**) |
| Unread count | `GET /api/notifications/unread-count` | – | `select('id',{count:'exact',head:true}).eq('is_read',false)` |
| Mark one read | `POST /api/notifications/:id/read` | – | `update notifications set is_read=true, read_at=now() where id=…` (**both columns must be set together**: `is_read ⇔ read_at is not null`) |
| Mark all read | `POST /api/notifications/read` | – | same with `.eq('is_read', false)` |
| Delete | `DELETE /api/notifications/:id` | – | own rows |

Notifications are **created only by database triggers / service role** (no client INSERT). Types: `project_update, proposal_decision, supervisor_feedback, milestone_deadline, submission_update, evaluation, assignment, system`. Frontend shape `{id,title,body,createdAt,read}` ← `{id,title,message,created_at,is_read}`.

## L. Dashboards (read models)

| Dashboard | Queries (all via user client) |
|---|---|
| Student | `teams/mine`; `v_project_overview` for the team's project; `milestones`; `v_project_activity order by created_at desc limit 10`; `feedback`; progress series = group `milestones` by month of `completion_date` |
| Supervisor | `v_project_overview` (assigned); distinct students via `team_members`; pending reviews = `submissions where submission_status in ('submitted','under_review')`; pending proposals = `projects where proposal_status in ('submitted','under_review')`; `v_project_activity` |
| Admin | counts: `profiles` by `role` and `account_status`; `v_project_overview` grouped by `ui_status`; `v_project_overview where is_delayed`; `v_supervisor_load`; `audit_logs` (admin only); recent registrations = `profiles order by created_at desc` |
Use `select(..., {count:'exact', head:true})` for counts instead of fetching rows. Cache admin aggregates server-side if the tables grow.

## M. Scheduled jobs (service role)
`POST /api/cron/overdue` → `rpc('mark_overdue_milestones')`; `POST /api/cron/deadlines` → `rpc('notify_upcoming_milestone_deadlines', { p_days_ahead: 3 })`. Protect with a secret header (e.g. Vercel Cron `CRON_SECRET`).

## N. Not in the database
Contact form (`POST /api/contact`): there is **no table** for it. Validate (message ≥ 20 chars), rate-limit, and deliver by e-mail/log; add a `contact_messages` table in a later migration only if persistence is wanted.

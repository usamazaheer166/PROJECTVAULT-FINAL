# API ↔ Database ↔ UI Mapping (Phase 3A)

Source of truth: the 55 route files under `app/api`, `lib/services/*`, migrations 001–038. Nothing below is invented; items that do not exist are listed in §4.

## 1. How the UI gets data
All dashboards load **one** snapshot: `GET /api/workspace` (new in Phase 3, read-only, any signed-in role). It runs with the caller's cookie-session client, so **RLS decides every row**, queries tables plus the migration-035 views, and caps each collection at 1,000 rows (reported in `truncated`). `components/workspace/WorkspaceProvider.jsx` adapts it (`lib/adapters`) into the shapes the pages already used, with loading (skeleton), error (retry) and empty states. Writes call the API directly through `lib/api-client`, then re-load the snapshot; success toasts appear only after the server confirmed.

| Snapshot key | Source (RLS-scoped) | Used for |
|---|---|---|
| profiles, departments, academic_sessions | tables | users, names, session label |
| teams, team_members | tables | teams, membership, leader |
| projects + v_project_overview | table + **view** (ui_status, progress, milestone counts, is_delayed, due_date) | project cards/status/progress |
| milestones, submissions, documents, feedback | tables | lists, history, downloads |
| evaluations (`is_current`) | table | evaluation lists/results (students only receive released rows via RLS) |
| v_project_activity | **view** | activity feeds |
| notifications (recipient = caller) | table | notification menu |
| v_supervisor_load (admin only) | **view** | assignment load bars |
| supervisor_assignments (active) | table | revoke on unassign |

## 2. Feature mapping
Role key: **S** student (`user`), **V** supervisor (`worker`), **A** admin. "RPC" = atomic SQL function (migrations 029–037).

| Feature | UI | Endpoint | Method / payload | DB objects | Role |
|---|---|---|---|---|---|
| Dashboard data | all dashboards | `/api/workspace` | GET | tables + views above | S V A |
| Profile (view/update) | navbar **Profile** dialog | Server Action `updateProfileAction` (auth module) | `{fullName, phone…}` | `profiles` | S V A |
| Notifications list | navbar menu | snapshot (`notifications`) | – | `notifications` | S V A |
| Mark all read | navbar | `/api/notifications/read-all` | POST | `notifications` | S V A |
| Create team | student/team | `/api/teams` | POST `{teamName}` | **RPC `create_team`** (team + leader membership, current session, caller's dept) | S |
| Add teammate | student/team | `/api/teams/:id/members` | POST `{email}` (or `registrationNumber`; admin `studentId`) | **RPC `find_student_by_email`** / `find_student_by_registration`; trigger caps team at 4 | S (leader) A |
| Create proposal draft | student/projects/new | `/api/projects` | POST `{title,abstract,description,category,teamId}` | `projects`, `proposal_revisions` | S |
| Upload proposal file | same | `/api/documents/upload` (≤4 MB) or `/api/documents/upload-url` + `/api/documents` | multipart `{file,projectId,category:"proposal"}` | `documents`, bucket `project-documents` | S |
| Submit proposal | same | `/api/projects/:id/submit` | POST | `projects.proposal_status` | S |
| View projects / detail / supervisor / team | student, supervisor, admin pages | snapshot | – | `projects`, `v_project_overview`, `teams`, `profiles` | all |
| Review proposal | supervisor/admin project page, admin/projects | `/api/projects/:id/review` | POST `{decision: approve\|request_revision\|reject, comments}` | **RPC `review_proposal`** | V A |
| Plan milestones | supervisor/projects/[id] | `/api/projects/:id/milestones` | POST `{title,dueDate,weightPercentage}` | `milestones.weight_percentage`, weight trigger (033) | V A |
| Submit milestone work | student/submissions | `/api/milestones/:id/submit` then `/api/documents/upload` (or signed upload) with `submissionId` | POST `{title,description}`; multipart | `submissions`, `documents`, bucket `project-submissions` | S |
| Review submission | supervisor/submissions | `/api/submissions/:id/review` | POST `{decision: approved\|revision_requested, feedback}` | **RPC `review_submission`** (submission + milestone + feedback) | V (assigned only) |
| Send feedback | supervisor/feedback | `/api/feedback` | POST `{projectId,milestoneId?,feedbackType,feedbackText}` | `feedback` | V A |
| Record evaluation | supervisor/evaluations | `/api/evaluations` | POST `{projectId,evaluationType,scores{6},comments}` | `evaluations.criteria_scores` (031) | V A |
| New revision | same | `/api/evaluations/:id` | PATCH `{scores,comments}` | `evaluations` (new revision row) | V A |
| Release evaluation | same | `/api/evaluations/:id/release` | POST | `evaluations.released_to_students` | V A |
| Download file | project detail, submissions | `/api/documents/:id/download` | GET → signed URL (60 s) | private buckets | role-checked |
| User list/search/filter | admin/users | snapshot (client-side filter ≤1,000) | – | `profiles` | A |
| Change account status | admin/users | `/api/users/:id` | PATCH `{accountStatus}` | `profiles.account_status` | A |
| Add supervisor | admin/users | Server Action `provisionAccountAction` then `/api/users/:id` PATCH `{designation,expertise}` | `{role:"worker",fullName,email,departmentId}` | Supabase Auth Admin invite (service role, server only); **RPC `admin_update_supervisor_details`** | A |
| Assign / reassign supervisor | admin/assignments | `/api/supervisor-assignments` | POST `{projectId,supervisorId}` | **RPC `assign_supervisor`** | A |
| Unassign | same | `/api/supervisor-assignments/:id` | PATCH `{status:"revoked"}` | `supervisor_assignments` | A |
| Supervisor load | admin/assignments | snapshot (`v_supervisor_load`) | – | **view** | A |
| Contact form | public /contact | `/api/contact` | POST `{name,email,institution?,subject,message}` | `contact_messages` (038, inserted by server) | public |
| Read/triage contact messages | **no UI yet** | `/api/contact`, `/api/contact/:id` | GET / PATCH `{status}` | `contact_messages` RLS (admin) | A |
| Registration + department list | /register | Server Action `registerAction`; departments read server-side | `{fullName,email,department,registrationNumber,password}` | Auth + trigger (029) | public |
| Deadline reminders | cron | `/api/cron/deadlines` | GET + `CRON_SECRET` | deadline RPCs | system |

## 3. States every page has
Loading → `LoadingSkeleton` (gate); error → `ErrorState` + retry (gate; failed *refresh* keeps last good data); empty → each list's existing empty state; success → toast after server confirmation; failure → server message in toast and/or dialog.

## 4. Existing API / DB capability with **no UI yet** (not invented, listed for Phase 4)
Academic sessions & department CRUD (`/api/academic-sessions`, `/api/departments`), milestone edit/delete, project edit/delete/status, team rename/leadership transfer/remove member, per-project progress/final-marks/revisions views, feedback edit, notification unread count/mark one, admin read/triage of contact messages, document delete, user profile `PATCH /api/users/me` (profile goes through the auth Server Action instead), browsing "available projects" (no such concept in the schema).

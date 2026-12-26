# ProjectVault — Frontend ↔ Database Compatibility

Sources: the real frontend (`ProjectVault-cloud1-frontend.zip`: `app/**/page.js`, `components/**`, `lib/mock-data.js`, `lib/data.js`, `lib/navigation.js`) and `FRONTEND_HANDOFF.md` (cross-checked: every `demoAction(...)` call site was located and mapped below). The frontend was **not modified**. Database objects are from the final 37-migration schema.

Legend — **P** persistent column · **D** derived (view/query) · **C** calculated statistic · **U** temporary UI state · **X** display-only/static · ⚑ added by this audit.

## 1. Routes (actual) and data they need

| Route | Data source (tables / views) | Role |
|---|---|---|
| `/`, `/about`, `/features`, `/how-it-works` | none (static marketing copy) | public |
| `/contact` | **no table** (see O1 and API_DATABASE_CONTRACT §N) | public |
| `/login`, `/register`, `/forgot-password` | Supabase Auth + `profiles` (+ public department list via service role) | public |
| `/student/dashboard` | `teams`,`team_members`,`v_project_overview`,`milestones`,`v_project_activity`,`feedback` | user |
| `/student/projects`, `/student/projects/[id]` | `v_project_overview`, `projects`, `teams`, `documents`, `proposal_reviews`, `supervisor_assignments` | user |
| `/student/projects/new` | `insert projects` + Storage + `documents` | user (leader) |
| `/student/team` | RPC `create_team`, `find_student_by_email`, `team_members` | user |
| `/student/milestones` | `milestones` (+`weight_percentage` ⚑) | user |
| `/student/submissions` | `submissions`, `documents`, Storage | user |
| `/student/feedback` | `feedback` | user |
| `/supervisor/dashboard` | `v_project_overview` (assigned), `submissions`, `projects` (pending), `v_project_activity` | worker |
| `/supervisor/projects`, `/[id]` | `v_project_overview`; review panel → RPC `review_proposal` | worker |
| `/supervisor/submissions` | `submissions`; RPC `review_submission` | worker |
| `/supervisor/feedback` | `insert feedback`, `feedback` | worker |
| `/supervisor/evaluations` | `evaluations` (`criteria_scores` ⚑), `v_project_final_marks` | worker |
| `/admin/dashboard` | counts over `profiles`, `v_project_overview`, `v_supervisor_load` ⚑, `audit_logs` | admin |
| `/admin/users` | `profiles`; RPCs `admin_set_*`, `admin_update_supervisor_details` ⚑ | admin |
| `/admin/projects`, `/[id]` | `v_project_overview`, `projects`; RPC `review_proposal` | admin |
| `/admin/assignments` | `v_supervisor_load`, RPC `assign_supervisor` | admin |
| `/admin/teams` | `teams`,`team_members` | admin |
| `/admin/monitoring` | `v_project_overview` (`is_delayed`), `submissions`, `audit_logs` | admin |
| `/admin/evaluations` | `evaluations`, `v_project_final_marks` | admin |

No route was invented. The header "Profile" and "Settings" menu items are `demoAction` stubs with no form; the profile contract is `profiles.full_name, phone, avatar_url` (AUTH_INTEGRATION_CONTRACT §7).

## 2. Role mapping

Student → `user` · Supervisor → `worker` · Administrator → `admin` (frontend handoff conflict note is **resolved: confirmed**). The frontend's `User.status` `active|inactive|pending` ↔ `account_status`: `active→active`, `pending→pending`, `inactive→suspended | deactivated` (use `suspended` for reversible, `deactivated` for permanent).

## 3. Status value mapping

| Frontend | Database | Notes |
|---|---|---|
| Project `pending` | `proposal_status ∈ (submitted, under_review)` and `project_status='pending_review'` | `v_project_overview.ui_status='pending'` |
| `changes_requested` | `proposal_status='revision_requested'` (`project_status='draft'`) | `ui_status='changes_requested'` |
| `approved` | `project_status='approved'` | |
| `in_progress` | `project_status ∈ (in_progress, under_review)` | `under_review` here = delivery review, shown as in progress |
| `completed` / `rejected` | same names | |
| *(none)* | `draft`, `cancelled` | extra DB states: draft proposals (student-only) and cancelled projects; UI needs labels for `draft` and `cancelled` |
| Milestone `completed` | `completed` | |
| Milestone `submitted` | `submitted`, `under_review` | |
| Milestone `pending` | `pending`, `in_progress`, `revision_requested` | `revision_requested` should get a distinct badge |
| Milestone `overdue` | `overdue` (set by cron job) **or** `due_date < today` and not approved/completed (`v_project_overview.is_delayed`) | the UI also needs `approved` (supervisor-accepted, not yet completed) |
| Submission `under_review` | `submitted`, `under_review` | |
| Submission `accepted` | `approved` | **renamed** |
| Submission `revision_requested` | `revision_requested` (and `rejected`) | |
| Feedback `approval` / `revision` / `comment` | `approval` / `revision_request` / `general` or `milestone` | `comment` with a milestone → `milestone` |
| Evaluation `draft` / `finalized` | unreleased current row / `released_to_students = true` | no separate status column |
| Review decision `approve` / `changes` / `reject` | `approved` / `revision_requested` / `rejected` | |
| Notification `{title, body, createdAt, read}` | `{title, message, created_at, is_read}` | |
| User `role` `student\|supervisor\|admin` | `user\|worker\|admin` | |

## 4. Forms — field-by-field

For each form: UI field → DB column; **R**equired/optional; type; validation (UI rule → DB rule); authorisation.

### 4.1 Login (`LoginForm`) — Supabase Auth
`email`(R,text) → Auth; `password`(R) → Auth; `remember` (U: session persistence). No table. After login read `profiles` (self). See AUTH contract §3.

### 4.2 Register (`RegisterForm`) — Supabase Auth + `profiles`
| UI | Database | R | Rule |
|---|---|---|---|
| `fullName` | `raw_user_meta_data.full_name` → `profiles.full_name` (text ≤200) | R | UI ≥3 |
| `email` | `auth.users.email` → `profiles.email` (unique, lower) | R | valid |
| `department` | `raw_user_meta_data.department_id` → `profiles.department_id` ⚑ (uuid of an active department; migration 029) | R | UI: chosen; DB ignores invalid ids |
| `password`, `confirmPassword` | Auth only | R | ≥8, letter+number (`config.toml` ⚑; hosted setting manual) |
Role: **none** (always `user`). `registration_number`: not in the form; admin-set.

### 4.3 Forgot password — `email` → Auth only.

### 4.4 Contact — `name,email,institution,subject,message` → **not persisted** (no table; see O1 and API_DATABASE_CONTRACT §N).

### 4.5 New proposal (`/student/projects/new`)
| UI | Database | R | UI rule → DB rule |
|---|---|---|---|
| `title` | `projects.project_title` | R | ≥10 → 5–300 |
| `abstract` | `projects.abstract` | R(UI) | 50–600 → ≤5000, nullable |
| `description` | `projects.description` | R(UI) | ≥80 → ≤50000, nullable |
| `category` | `projects.category` | opt | list → free text ≤100 |
| `teamId` | `projects.team_id` (+ `department_id`,`academic_session_id` copied from the team; composite FK enforces agreement) | R | caller must be **leader**; team may have **one live project** |
| file (.pdf .doc .docx ≤10 MB) | Storage `project-documents/<project_id>/general/<file>` + `documents(document_category='proposal')` | R(UI) | bucket 25 MB, MIME list ✔ |
| — | `created_by = auth.uid()`, `project_code` (auto `PV-YYYY-nnnn`), statuses `draft/draft` | | |
Ops: insert projects → upload → insert documents → (on "Submit") `update proposal_status='submitted'`. Auth: team leader. Verified end to end in test `06` ("new proposal flow").

### 4.6 Team (`/student/team`)
| UI | Database | Notes |
|---|---|---|
| `teamName` | `teams.team_name` (2–120, unique per session, case-insensitive) | via RPC `create_team` (⚑ atomic: also inserts the leader row, uses caller's department + current session) |
| `memberEmail` | resolved with RPC `find_student_by_email` ⚑ → `team_members.student_id` | same department, active student, not already in a team this session; **max 4 active members now enforced by trigger ⚑** (UI rule `MAX_MEMBERS = 4` matches) |
Auth: create = student; add/remove = leader. Remove = `status='removed'` (rows are never deleted).

### 4.7 Milestone submission (`/student/submissions`)
| UI | Database |
|---|---|
| `milestoneId` | `submissions.milestone_id` (R; `submission_type='milestone'`) |
| files (.pdf .doc .docx .zip .pptx **.mp4** ≤50 MB, multiple) | one `submissions` row + N `documents` rows in `project-submissions/<project>/<submission>/<file>`; **mp4 now allowed ⚑ (migration 032)** |
| `note` | `submissions.description` |
| *(no field)* | `submissions.title` is **NOT NULL (2–200)** → API generates it (e.g. milestone title + revision) |
| *(no field)* | `submitted_by = uid`, `revision_number` (auto), status forced `submitted` |
Display: UI shows one row per upload `{fileName,fileSize,version}` → DB: `documents.file_name/file_size` joined to `submissions.revision_number`.

### 4.8 Proposal review (supervisor / admin, `ProjectDetail` ReviewPanel)
`reviewComment` → `proposal_reviews.comments` (UI ≥10 unless approving; DB: **required, non-empty, for reject/revision**); decision → `review_status`. Via RPC `review_proposal` ⚑. Authorisation: admin or **assigned** supervisor. A project needs an assigned supervisor before a supervisor can review (admin can always review).

### 4.9 Submission review (`/supervisor/submissions`)
decision `accepted|revision_requested` → `submissions.submission_status` `approved|revision_requested`; `feedback` (≥10 UI) → `feedback.feedback_text` (DB required for revision/reject). RPC `review_submission` ⚑ also moves the milestone. Assigned supervisor only.

### 4.10 Feedback (`/supervisor/feedback`)
`projectId`, `milestoneId`(opt), `type`, `comment` → `feedback.project_id, milestone_id, feedback_type, feedback_text` (+ `supervisor_id = uid`, optional `student_id`, `submission_id`). Authorisation: assigned supervisor. Admin cannot create feedback (RLS) — the UI has no admin feedback form.

### 4.11 Evaluation (`EvaluationForm`)
`score_problem/design/implementation/testing/documentation/presentation` (rubric 15/20/30/15/10/10) → **`evaluations.criteria_scores` ⚑** (jsonb), `marks_obtained = Σ`, `total_marks = 100`, `evaluation_type='final'`; `comments` (≥15 UI) → `comments` (≤10000). Draft/finalize → see §3. Per-criterion maxima are an application rule (DB checks only Σ = marks, 0 ≤ marks ≤ total).

### 4.12 Add supervisor (admin `/admin/users`)
`fullName` → `profiles.full_name`; `email` → Auth + `profiles.email`; `department` → `profiles.department_id`; **`designation` → `profiles.designation` ⚑; `expertise` → `profiles.expertise text[]` ⚑** (UI is comma separated → split); capacity (shown on `/admin/assignments`) → **`profiles.supervision_capacity` ⚑**. Flow in AUTH contract §6.

### 4.13 Admin reject proposal (`reason` ≥10) → `proposal_reviews.comments` with `review_status='rejected'` (RPC `review_proposal`).

### 4.14 Assignment (`/admin/assignments`) — `supervisorId` per project → RPC `assign_supervisor` (inactive supervisors rejected by the database too).

## 5. Dashboard statistics

| Dashboard value | Class | Source |
|---|---|---|
| Counts by role / status (admin) | C | `count` on `profiles` grouped by `role`,`account_status` |
| Projects by status, donut | C | `v_project_overview` group by `ui_status` |
| `progress` (0–100) | D ⚑ | `v_project_overview.progress` = Σ(weight × completion) / Σ weight (plain average if no weights) |
| `delayed` "Behind schedule" | D ⚑ | `v_project_overview.is_delayed` |
| Milestones completed/pending, next due | D ⚑ | `milestones_completed`, `milestones_total`, `next_due_date` |
| Recent activity timeline | D ⚑ | `v_project_activity` (role-safe; `audit_logs` is admin-only) |
| Supervisor load bars | D ⚑ | `v_supervisor_load.active_projects / supervision_capacity` |
| Planned vs actual progress series | C | planned = milestone `due_date`s cumulated by `weight_percentage`; actual = by `completion_date` (monthly grouping in API) |
| Activity series (submissions/reviews per month) | C | `submissions.submitted_at`, `proposal_reviews.reviewed_at` grouped by month |
| Distinct students (supervisor) | D | `team_members` of assigned projects |
| Pending reviews | D | `submissions.submission_status in ('submitted','under_review')` |
| Final marks | D | `v_project_final_marks` |
| Notifications list/unread | P | `notifications` |
| Chart axes, tabs, filters, drawer state, search text, card/table toggle, ripple/cursor effects | U | not stored |
| Marketing copy, demo identities (`CURRENT_USER_IDS`), `PROJECT_CATEGORIES`, `DEPARTMENTS` constants | X | static (departments should come from `departments`) |

## 6. Mock field classification (frontend `lib/mock-data.js`)

| Mock entity.field | Class → database |
|---|---|
| User.id,name,email,role,department,status,joinedAt,regNo | P → `profiles.id, full_name, email, role, department_id, account_status, created_at, registration_number` |
| User.designation, expertise, capacity | P ⚑ → `designation, expertise, supervision_capacity` |
| Team.name, leaderId, memberIds, createdAt | P/D → `teams.team_name`, `team_members(member_role='leader')`, `team_members`, `teams.created_at` |
| Team.projectId | D → `projects.team_id` (reverse) |
| Project.title, abstract, description, category | P → `project_title, abstract, description, category` |
| Project.status | D ⚑ → `v_project_overview.ui_status` |
| Project.teamId, supervisorId | P → `team_id`, `assigned_supervisor_id` |
| Project.progress, delayed | D ⚑ |
| Project.createdAt, updatedAt, dueDate | P → `created_at, updated_at, expected_completion_date` |
| Project.documents[] | D → `documents` rows (`document_category` → type label; `file_size` → formatted) |
| Milestone.title, dueDate, status | P → `milestone_title, due_date, milestone_status` (mapped, §3) |
| Milestone.weight | P ⚑ → `weight_percentage` |
| Submission.title, fileName, fileSize, submittedBy, submittedAt, status, version | P/D → `submissions.title, submitted_by, submitted_at, submission_status, revision_number` + `documents.file_name, file_size` |
| Feedback.* | P → `feedback` (§3 type mapping; `authorId` → `supervisor_id`) |
| Evaluation.scores | P ⚑ → `criteria_scores`; `status` → release flag |
| Activity.* | D ⚑ → `v_project_activity` |

## 7. Incompatibilities found and resolution

| # | Finding | Resolution |
|---|---|---|
| 1 | Registration department could not be stored (guarded column) → student stuck without team creation | migration **029** |
| 2 | No columns for designation, expertise, capacity | migration **030** ⚑ |
| 3 | Evaluation rubric (6 criteria) not storable | migration **031** ⚑ |
| 4 | `.mp4` accepted by UI but rejected by MIME rules | migration **032** ⚑ |
| 5 | Milestone `weight` missing; team size 4 enforced only in UI | migration **033** ⚑ |
| 6 | Non-atomic multi-step flows (team create, proposal review, submission review) | RPCs in **034** ⚑ |
| 7 | UI adds teammates by e-mail; only a registration-number lookup existed | `find_student_by_email` (034) ⚑ |
| 8 | Derived dashboard values, role-safe activity feed, supervisor load had no source | views in **035** ⚑ |
| 9 | Status vocabularies differ (§3) | mapping documented; `ui_status` provided for projects; the rest mapped in the API layer |
| 10 | Suspended users could still read teammates' profiles and notifications (security) | migrations **036**, **037** |
| **Open (no DB change by design)** | | |
| O1 | Contact form has no table | store nothing (anti-spam surface) or add `contact_messages` later |
| O2 | Submission `title` has no UI field | API generates |
| O3 | Evaluation "draft" creates revision rows | by design (immutable marks); API may debounce |
| O4 | UI category list & `DEPARTMENTS` constants are hard-coded | departments come from the table; categories stay free text |
| O5 | Frontend lacks UI for `draft`/`cancelled`/`approved`(milestone) badges, reset-password page | frontend task |
| O6 | Dashboard search (`?q=`) is client-side text search | API `ilike` on `project_title` (+ trigram index later if needed) |
| O7 | Registration number not collected at sign-up | admin-set; optional |

# ProjectVault — API Documentation

All API endpoints live under `app/api/**` (55 Route Handler files). Every route returns a consistent JSON envelope:
- **Success**: `{ "success": true, "message": "...", "data": ..., "meta": ... }`
- **Error**: `{ "success": false, "error": { "code": "...", "message": "...", "details": [...] } }`

Every state-changing route (`POST`, `PATCH`, `PUT`, `DELETE`) enforces same-origin CSRF verification (`lib/server/csrf.js`), strict input validation (unknown fields return `422`), role guards, and rate limiting.

---

## 1. Workspace & Dashboards

| Method | Endpoint | Roles | Purpose |
|---|---|---|---|
| `GET` | `/api/workspace` | All active | RLS-scoped dashboard snapshot (tables + migration-035 views, capped at 1,000 rows/collection) |
| `GET` | `/api/dashboard/student` | `user` | Student aggregate metrics |
| `GET` | `/api/dashboard/supervisor` | `worker` | Supervisor aggregate metrics |
| `GET` | `/api/dashboard/admin` | `admin` | Admin aggregate metrics |

## 2. Users, Departments & Academic Sessions

| Method | Endpoint | Roles | Purpose |
|---|---|---|---|
| `GET` / `PATCH` | `/api/users/me` | All active | Read/update own profile (`fullName`, `phone`, `avatarUrl`) |
| `GET` | `/api/users` | `admin` | Paginated user search & role/status filter |
| `GET` / `PATCH` | `/api/users/:id` | `admin` | View user; update role, accountStatus, department, regNo, designation, expertise, supervisionCapacity |
| `GET` / `POST` | `/api/departments` | All / `admin` | List departments (RLS: non-admins see active); create department |
| `GET` / `PATCH` | `/api/departments/:id` | All / `admin` | View or update department name, code, description, status |
| `GET` / `POST` | `/api/academic-sessions` | All / `admin` | List academic sessions; create session |
| `GET` / `PATCH` | `/api/academic-sessions/:id` | All / `admin` | View or update session dates and status (`upcoming`, `current`, `completed`, `archived`) |

## 3. Teams & Membership

| Method | Endpoint | Roles | Purpose |
|---|---|---|---|
| `GET` / `POST` | `/api/teams` | All / `user` | List visible teams; create team atomically (`create_team` RPC) |
| `GET` / `PATCH` | `/api/teams/:id` | All / Leader, `admin` | View team + members; rename team (`teamName`) |
| `GET` / `POST` | `/api/teams/:id/members` | All / Leader, `admin` | List members; add student by `email`, `registrationNumber`, or admin `studentId` |
| `DELETE` | `/api/teams/:id/members/:userId` | Self, Leader, `admin` | Leave (`left`) or remove (`removed`) active non-leader member |
| `POST` | `/api/teams/:id/transfer-leadership` | Leader, `admin` | Atomically transfer leadership (`transfer_team_leadership` RPC) |
| `POST` | `/api/teams/:id/claim-leadership` | `user` | Claim leadership if permitted by RLS |

## 4. Projects & Proposals

| Method | Endpoint | Roles | Purpose |
|---|---|---|---|
| `GET` / `POST` | `/api/projects` | All / `user` | List visible projects; create proposal draft |
| `GET` / `PATCH` / `DELETE` | `/api/projects/:id` | Scoped | View project; edit draft/revision_requested proposal; delete draft |
| `POST` | `/api/projects/:id/submit` | Leader, `admin` | Submit or resubmit proposal (snapshots `proposal_revisions`) |
| `POST` | `/api/projects/:id/review` | Assigned `worker`, `admin` | Atomic `review_proposal` RPC (`approve`, `request_revision`, `reject`) |
| `POST` | `/api/projects/:id/approve` · `reject` · `request-revision` | Assigned `worker`, `admin` | Convenience proposal review aliases |
| `PATCH` | `/api/projects/:id/status` | Assigned `worker`, `admin` | Update Phase-2 project status (`in_progress`, `under_review`, `completed`, `cancelled`) |
| `GET` | `/api/projects/:id/revisions` | Scoped | Proposal snapshots & review decision history |
| `GET` | `/api/projects/:id/progress` | Scoped | Milestone completion breakdown |
| `GET` | `/api/projects/:id/final-marks` | Scoped | Final evaluation summary (students see only after release) |

## 5. Supervisor Assignments

| Method | Endpoint | Roles | Purpose |
|---|---|---|---|
| `GET` / `POST` | `/api/supervisor-assignments` | All / `admin` | List assignments; atomically assign/reassign supervisor (`assign_supervisor` RPC) |
| `GET` / `PATCH` | `/api/supervisor-assignments/:id` | All / `admin` | View assignment; revoke/complete/reassign |

## 6. Milestones, Submissions & Documents

| Method | Endpoint | Roles | Purpose |
|---|---|---|---|
| `GET` / `POST` | `/api/projects/:id/milestones` | Scoped / `worker`, `admin` | List project milestones; create milestone (weight sum ≤ 100%) |
| `GET` / `PATCH` / `DELETE` | `/api/milestones/:id` | Scoped / `worker`, `admin` | View, edit, or delete milestone |
| `POST` | `/api/milestones/:id/submit` | Team member | Create submission linked to milestone |
| `GET` / `POST` | `/api/submissions` | Scoped / `user` | List submissions; create general/milestone submission |
| `GET` / `PATCH` | `/api/submissions/:id` | Scoped | View or update submission |
| `POST` | `/api/submissions/:id/review` | Assigned `worker` | Atomic `review_submission` RPC (`approved`/`accepted`, `revision_requested`, `rejected`) |
| `POST` | `/api/submissions/:id/request-revision` | Assigned `worker` | Request revision with feedback |
| `GET` | `/api/submissions/:id/history` | Scoped | Revision history of a submission |
| `GET` / `POST` | `/api/documents` | Scoped | List documents; register large signed-URL upload (with magic-byte content verification) |
| `POST` | `/api/documents/upload` | Scoped | Direct multipart upload (≤ 4 MB, extension/MIME/magic-byte checked) |
| `POST` | `/api/documents/upload-url` | Scoped | Generate signed upload token for files > 4 MB (up to 50 MB in submissions) |
| `GET` / `DELETE` | `/api/documents/:id` | Scoped | View metadata; delete document + remove storage object |
| `GET` | `/api/documents/:id/download` | Scoped | Generate 60-second signed download URL (private buckets) |

## 7. Feedback, Evaluations, Notifications, Contact & Cron

| Method | Endpoint | Roles | Purpose |
|---|---|---|---|
| `GET` / `POST` | `/api/feedback` | Scoped / Assigned `worker` | List feedback; create feedback |
| `GET` / `PATCH` | `/api/feedback/:id` | Scoped / Author | View or append corrected feedback row (`supersedes_id`) |
| `GET` / `POST` | `/api/evaluations` | Scoped / `worker`, `admin` | List evaluations; record rubric evaluation (`criteria_scores`) |
| `GET` / `PATCH` | `/api/evaluations/:id` | Scoped / `worker`, `admin` | View or record a new unreleased evaluation revision |
| `POST` | `/api/evaluations/:id/release` | `worker`, `admin` | Release evaluation marks & comments to students (immutable once released) |
| `GET` | `/api/notifications` | All active | List caller's notifications |
| `GET` | `/api/notifications/unread-count` | All active | Caller's unread notification count |
| `PATCH` | `/api/notifications/:id/read` | All active | Mark single notification as read |
| `POST` | `/api/notifications/read-all` | All active | Mark all notifications as read |
| `POST` | `/api/contact` | **Public** | Submit contact message (Origin-checked, 5 req / 10 min per IP) |
| `GET` | `/api/contact` | `admin` | List contact messages |
| `PATCH` | `/api/contact/:id` | `admin` | Update contact message status (`new`, `read`, `archived`) |
| `GET` | `/api/cron/deadlines` | `CRON_SECRET` Bearer | Run `mark_overdue_milestones` + `send_deadline_reminders` |

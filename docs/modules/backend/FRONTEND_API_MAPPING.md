# Frontend → API Mapping

Source: every `demoAction(...)` call site and every selector in `lib/data.js`. **No frontend component was modified.** The only frontend-adjacent file added is `lib/api-client/client.js` (unused until the integration agent wires it in). Do not change the dark navy theme or animations while integrating.

Conventions: *Loading* = existing `loading.js` skeleton / `LoadingSkeleton`; *Error* = existing `ErrorState` for `GET`s and `toast.error(message)` for writes (sonner), using `ApiClientError.message` and field-level `details` for forms. Response data uses DB column names — see "Shape differences".

## A. Write actions (`demoAction` sites)

| # | Component / page | Mock action | Endpoint | Method | Required request fields | Success response | Role |
|---|---|---|---|---|---|---|---|
| 1 | `app/student/projects/new/page.js:77` | "Save draft" | `/api/projects` (create), then `/api/projects/{id}` (update) | POST / PATCH | `title`, `teamId`, `abstract?`, `description?`, `category?` | 201/200 project | user |
| 2 | `…/projects/new/page.js:87` | "Submit proposal" | `/api/projects` → `/api/documents/upload` (file, `category=proposal`) → `/api/projects/{id}/submit` | POST ×3 | project fields; multipart `file`,`projectId`,`category`; none | project (`proposal_status:"submitted"`) | user |
| 3 | `app/student/team/page.js:31` | "Create team" | `/api/teams` | POST | `teamName`, `academicSessionId` | 201 team + members | user |
| 4 | `app/student/team/page.js:31` | "Invite {email}" | `/api/teams/{id}/members` | POST | `registrationNumber` (**not email** — see gaps) | members list | user (leader) |
| 5 | `app/student/submissions/page.js:25` | "Upload submission" | `/api/milestones/{id}/submit` → `/api/documents/upload` (per file, `submissionId`, `category=milestone_report`) | POST | `title`, `description?`; multipart per file; >4 MB use `uploadLargeFile` | 201 submission; 201 document | user |
| 6 | `components/dashboard/views/ProjectDetail.jsx:190` (ReviewPanel) | approve / changes / reject | `/api/projects/{id}/review` | POST | `decision` (`approve`\|`changes`\|`reject`), `comments` (≥10 unless approve) | project | worker (assigned), admin |
| 7 | `app/admin/projects/page.js:19` | approve / reject proposal | `/api/projects/{id}/approve` · `/reject` | POST | `comments` (reject) | project | admin |
| 8 | `app/supervisor/submissions/page.js:35` | accept / request revision | `/api/submissions/{id}/review` (or `/request-revision`) | POST | `decision` (`accepted`\|`revision_requested`), `feedback` ≥10 | submission + `meta.warnings` | worker, admin |
| 9 | `app/supervisor/feedback/page.js:26` | "Send feedback" | `/api/feedback` | POST | `projectId`, `feedbackText`, `feedbackType` (`approval`→`approval`, `revision`→`revision_request`, `comment`→`general`/`milestone`), `milestoneId?` | 201 feedback | worker |
| 10 | `components/dashboard/views/Evaluation.jsx:77` | "Save draft evaluation" | **not supported** — DB has no draft state (evaluations are immutable, unreleased until released) | — | — | Use create (#11) and simply do not release | — |
| 11 | `Evaluation.jsx:97` | "Finalize evaluation" | `/api/evaluations` (new) or `/api/evaluations/{id}` PATCH (revise) then `/api/evaluations/{id}/release` | POST/PATCH, POST | `projectId`, `evaluationType:"final"`, `scores{problem,design,implementation,testing,documentation,presentation}`, `comments` ≥15 | evaluation | worker, admin |
| 12 | `app/admin/assignments/page.js:86` | "Save assignments" | `/api/supervisor-assignments` per changed project (new) or PATCH `{supervisorId}` | POST/PATCH | `projectId`, `supervisorId` | 201 assignment | admin |
| 13 | `app/admin/users/page.js:46` | "Add supervisor" | **planned, not implemented** (needs Auth admin API; Cloud 2) | — | — | — | admin |
| 14 | `app/admin/users/page.js:111` | activate / deactivate account | `/api/users/{id}` | PATCH | `accountStatus` (`active`\|`deactivated`) | user | admin |
| 15 | `components/dashboard/views/Lists.jsx:59`, `ProjectDetail.jsx:120` | "Download file" | `/api/documents/{id}/download` | GET | — | `{ url }` → `window.location = url` | any (RLS) |
| 16 | `DashboardNavbar.jsx:112` | "Mark all as read" | `/api/notifications/read-all` | POST | — | `{ updated }` | any |
| 17 | `DashboardNavbar.jsx:137-138` | Profile / account settings | `/api/users/me` | GET / PATCH | `fullName?`, `phone?`, `avatarUrl?` | profile | any |
| 18 | `components/landing/ContactForm.jsx` (shows a "not connected" message; not a `demoAction` call) | Contact form | **planned, not implemented** (no table) | — | — | — | public |

## B. Read selectors (`lib/data.js` → API)

| Selector / screen | Endpoint | Notes |
|---|---|---|
| `getCurrentUser` (all dashboards) | `GET /api/users/me` | includes `department` |
| `getUsers` (admin users page) | `GET /api/users?role=&status=&search=&page=` | role mapping: student=`user`, supervisor=`worker` |
| `getProjects*` (project browsers) | `GET /api/projects?search=&status=&scope=assigned` | UI status `pending`→`proposal_status=submitted,under_review`; `changes_requested`→`proposal_status=revision_requested`; `approved/in_progress/completed/rejected` → `project_status` |
| `getProject` (detail pages) | `GET /api/projects/{id}` + `/revisions` + `/progress` + `/final-marks` | |
| `getTeam*` | `GET /api/teams`, `GET /api/teams/{id}` (includes members) | |
| `getMilestones` | `GET /api/projects/{id}/milestones` | |
| `getSubmissions` | `GET /api/submissions?projectId=&status=` | detail incl. `documents[]` via `/submissions/{id}` |
| `getFeedback` | `GET /api/feedback?projectId=` | `is_superseded` flag |
| `getEvaluations` | `GET /api/evaluations?projectId=` | students only see released |
| Student dashboard | `GET /api/dashboard/student` | |
| Supervisor dashboard | `GET /api/dashboard/supervisor` | |
| Admin dashboard | `GET /api/dashboard/admin` | |
| Notifications dropdown | `GET /api/notifications?unread=true`, `GET /api/notifications/unread-count` | `message`↔frontend `body`; `PATCH /api/notifications/{id}/read` |
| Admin assignments page | `GET /api/supervisor-assignments?status=active`, `GET /api/users?role=worker` | `capacity` bars: **no DB source** (gap) |
| Departments / sessions (filters, forms) | `GET /api/departments`, `GET /api/academic-sessions` | These require authentication. The public **Register** form's department dropdown runs before login, so Cloud 2/the integrator must supply an unauthenticated source (not provided by this API) |

Loading/Error: each list screen shows its skeleton until `api.get` resolves; on `ApiClientError` show `ErrorState` with a retry. Empty arrays → existing `EmptyState`.

## C. Shape differences the integration agent must map (mock → API)

| Mock field | API field |
|---|---|
| `user.name` / `role: student\|supervisor\|admin` | `full_name` / `role: user\|worker\|admin` |
| `user.status: active\|inactive\|pending` | `account_status: active\|pending\|suspended\|deactivated` |
| `project.title/abstract/status/supervisorId/teamId/dueDate` | `project_title`, `abstract`, `project_status`+`proposal_status`, `assigned_supervisor_id`, `team_id`, `expected_completion_date` |
| `project.progress`, `project.delayed` | derive: `/projects/{id}/progress` (`averageCompletion`, `overdue>0`) — **no weights in DB** |
| `project.documents[]` | `GET /api/documents?projectId=` |
| `milestone.title/weight/status` | `milestone_title`, *(no weight column)*, `milestone_status` (`completed`≈`approved`/`completed`) |
| `submission.fileName/fileSize/version/status` | from `documents[]` (`file_name`,`file_size`), `revision_number`, `submission_status` (`accepted`→`approved`) |
| `feedback.comment/type` | `feedback_text`, `feedback_type` |
| `evaluation.scores{6}` | request: `scores`; response: only `marks_obtained`/`total_marks` (**breakdown not stored**) |
| `notification.body/read/createdAt` | `message`, `is_read`, `created_at` |

## D. Files the integration agent must modify

`lib/data.js` (replace selectors; keep exports), `lib/demo.js` (remove usage), and the `demoAction` sites listed in table A: `components/dashboard/views/{Evaluation,Lists,ProjectDetail}.jsx`, `components/dashboard/DashboardNavbar.jsx`, `app/supervisor/{submissions,feedback}/page.js`, `app/admin/{projects,users,assignments}/page.js`, `app/student/{projects/new,team,submissions}/page.js`, and `components/landing/ContactForm.jsx` once a contact table exists. Pages currently importing from `lib/data.js` need `useEffect`/SWR-style loading (the pages are client components). Call `setAccessTokenProvider(...)` once with Cloud 2's session token getter.

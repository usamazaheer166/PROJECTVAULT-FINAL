# API Endpoints Reference

Generated from the route files in `app/api/**/route.js` (76 handlers across 52 route files). Every endpoint below **is implemented**.
"any" = any authenticated active user; Row Level Security then limits the rows. The "Rate-limit bucket" column is the in-memory limiter class (see API_SECURITY_REPORT.md).

Base path: `/api`. All responses use the envelope in API_DOCUMENTATION.md. Roles are canonical DB roles: `admin`, `worker` (supervisor), `user` (student).

| Method | Path | Roles | Rate-limit bucket |
|---|---|---|---|
| GET | `/api/academic-sessions` | any | - |
| POST | `/api/academic-sessions` | admin | write |
| PATCH | `/api/academic-sessions/{id}` | admin | write |
| GET | `/api/cron/deadlines` | none (CRON_SECRET) | - |
| GET | `/api/dashboard/admin` | admin | - |
| GET | `/api/dashboard/student` | user | - |
| GET | `/api/dashboard/supervisor` | worker | - |
| GET | `/api/departments` | any | - |
| POST | `/api/departments` | admin | write |
| PATCH | `/api/departments/{id}` | admin | write |
| GET | `/api/documents` | any | - |
| POST | `/api/documents` | any | upload |
| POST | `/api/documents/upload` | any | upload |
| POST | `/api/documents/upload-url` | any | upload |
| GET | `/api/documents/{id}` | any | - |
| DELETE | `/api/documents/{id}` | any | sensitive |
| GET | `/api/documents/{id}/download` | any | sensitive |
| GET | `/api/evaluations` | any | - |
| POST | `/api/evaluations` | worker, admin | sensitive |
| GET | `/api/evaluations/{id}` | any | - |
| PATCH | `/api/evaluations/{id}` | worker, admin | sensitive |
| POST | `/api/evaluations/{id}/release` | worker, admin | sensitive |
| GET | `/api/feedback` | any | - |
| POST | `/api/feedback` | worker | write |
| GET | `/api/feedback/{id}` | any | - |
| PATCH | `/api/feedback/{id}` | worker | write |
| GET | `/api/milestones/{id}` | any | - |
| PATCH | `/api/milestones/{id}` | worker, admin | write |
| DELETE | `/api/milestones/{id}` | worker, admin | sensitive |
| POST | `/api/milestones/{id}/submit` | user | write |
| GET | `/api/notifications` | any | - |
| POST | `/api/notifications/read-all` | any | write |
| GET | `/api/notifications/unread-count` | any | - |
| PATCH | `/api/notifications/{id}/read` | any | write |
| GET | `/api/projects` | any | - |
| POST | `/api/projects` | user, admin | write |
| GET | `/api/projects/{id}` | any | - |
| PATCH | `/api/projects/{id}` | any | write |
| DELETE | `/api/projects/{id}` | user, admin | sensitive |
| POST | `/api/projects/{id}/approve` | worker, admin | sensitive |
| GET | `/api/projects/{id}/final-marks` | any | - |
| GET | `/api/projects/{id}/milestones` | any | - |
| POST | `/api/projects/{id}/milestones` | worker, admin | write |
| GET | `/api/projects/{id}/progress` | any | - |
| POST | `/api/projects/{id}/reject` | worker, admin | sensitive |
| POST | `/api/projects/{id}/request-revision` | worker, admin | sensitive |
| POST | `/api/projects/{id}/review` | worker, admin | sensitive |
| GET | `/api/projects/{id}/revisions` | any | - |
| POST | `/api/projects/{id}/status` | worker, admin | sensitive |
| POST | `/api/projects/{id}/submit` | user, admin | sensitive |
| GET | `/api/submissions` | any | - |
| POST | `/api/submissions` | user | write |
| GET | `/api/submissions/{id}` | any | - |
| PATCH | `/api/submissions/{id}` | worker, admin | sensitive |
| GET | `/api/submissions/{id}/history` | any | - |
| POST | `/api/submissions/{id}/request-revision` | worker, admin | sensitive |
| POST | `/api/submissions/{id}/review` | worker, admin | sensitive |
| GET | `/api/supervisor-assignments` | any | - |
| POST | `/api/supervisor-assignments` | admin | sensitive |
| GET | `/api/supervisor-assignments/{id}` | any | - |
| PATCH | `/api/supervisor-assignments/{id}` | admin | sensitive |
| DELETE | `/api/supervisor-assignments/{id}` | admin | sensitive |
| GET | `/api/teams` | any | - |
| POST | `/api/teams` | user | write |
| GET | `/api/teams/{id}` | any | - |
| PATCH | `/api/teams/{id}` | any | write |
| POST | `/api/teams/{id}/claim-leadership` | user | write |
| GET | `/api/teams/{id}/members` | any | - |
| POST | `/api/teams/{id}/members` | user, admin | sensitive |
| DELETE | `/api/teams/{id}/members/{userId}` | user, admin | sensitive |
| POST | `/api/teams/{id}/transfer-leadership` | user, admin | sensitive |
| GET | `/api/users` | any | - |
| GET | `/api/users/me` | any | - |
| PATCH | `/api/users/me` | any | write |
| GET | `/api/users/{id}` | any | - |
| PATCH | `/api/users/{id}` | admin | sensitive |

## Common query parameters (list endpoints)

| Param | Meaning |
|---|---|
| `page`, `pageSize` | 1-based page, 1–100 (default 20) |
| `sortBy`, `sortDir` | Allow-listed column per endpoint; `asc`/`desc`. A stable `id` tiebreaker is always added |
| `search` (or `q`) | Case-insensitive text search (special characters stripped, max 100 chars) |
| `status`, `type`, `category` | Comma-separated enum values validated against DB CHECK constraints |
| `departmentId`, `sessionId`, `supervisorId`, `teamId`, `projectId`, `milestoneId`, `submissionId` | UUID filters |
| `from`, `to` | `YYYY-MM-DD` date range |

Endpoint-specific filters: projects (`scope=all|assigned`, `proposalStatus`), evaluations (`history=true`, `released=true|false`), notifications (`unread=true`).

## Planned (NOT implemented — no schema support or owned by another agent)

| Planned | Reason |
|---|---|
| `POST /api/contact` | No table for contact messages exists |
| `POST /api/admin/supervisors` | Creating an auth user needs Supabase Auth admin API — Cloud 2 scope |
| `GET /api/activity` | No activity table; use submissions/feedback lists or admin-only `audit_logs` (not exposed) |
| `POST /api/evaluations/{id}/unrelease` | Not required by frontend; DB allows it but it was deliberately not exposed |

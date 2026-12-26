# API Documentation

Architecture: Next.js App Router Route Handlers → `lib/server/route.js` wrapper (auth, role check, rate limit, validation, error envelope) → `lib/services/*` (business rules + Supabase queries) → Supabase Postgres/Storage with the **caller's own JWT** so RLS applies. The full endpoint list is in `API_ENDPOINTS_REFERENCE.md`.

## Authentication

Send `Authorization: Bearer <supabase access token>` (or a Supabase SSR cookie session). The token is verified with `supabase.auth.getUser()`; the role is loaded from `profiles.role`. Client-supplied roles/user IDs are never used. See `lib/server/auth.js` and `BACKEND_HANDOFF.md`.

## Envelope

```json
{ "success": true, "message": "Projects retrieved", "data": [ ... ], "meta": { "pagination": { "page": 1, "pageSize": 20, "total": 41, "totalPages": 3, "hasMore": true }, "sort": { "sortBy": "created_at", "sortDir": "desc" } } }
```
```json
{ "success": false, "message": "Request validation failed", "error": { "code": "VALIDATION_FAILED", "details": [ { "field": "title", "message": "must be at least 10 characters" } ] } }
```
`204` responses have no body. Every response carries `Cache-Control: private, no-store`. Field names in `data` are the **database column names** (snake_case) with joined objects (e.g. `team`, `supervisor`); request bodies use camelCase.

## Examples

**Create a project draft** — `POST /api/projects` (role `user`/`admin`)
```json
{ "title": "AI-based plagiarism detector", "teamId": "2000…0001", "abstract": "…50–600 chars…", "description": "…≥80 chars…", "category": "Machine Learning" }
```
→ `201` with the project (`proposal_status: "draft"`). Department and session are derived from the team; `created_by` is the session user. Any other field (e.g. `proposal_status`) → `422`.

**Submit** — `POST /api/projects/{id}/submit` (no body) → project with `proposal_status: "submitted"` (DB snapshots a `proposal_revisions` row; assigned supervisor is notified by trigger).

**Review a proposal** — `POST /api/projects/{id}/review` (role `worker` = assigned supervisor, or `admin`)
```json
{ "decision": "request_revision", "comments": "Please narrow the scope and add a test plan." }
```
`decision`: `start_review | approve | reject | request_revision` (`changes` accepted as an alias for `request_revision`). `comments` is required for `reject`/`request_revision` (≥10 chars). Shortcuts: `/approve`, `/reject`, `/request-revision` take `{ "comments" }`.

**Team** — `POST /api/teams` `{ "teamName": "Team Atlas", "academicSessionId": "…" }`; add member `POST /api/teams/{id}/members` `{ "registrationNumber": "2022-CS-014" }`; `DELETE /api/teams/{id}/members/{userId}` soft-removes (`removed`, or `left` when removing yourself).

**Assign supervisor** — `POST /api/supervisor-assignments` `{ "projectId": "…", "supervisorId": "…" }` (admin; atomic RPC `assign_supervisor`, keeps history). Reassign: `PATCH /api/supervisor-assignments/{id}` `{ "supervisorId": "…" }`. Close: `{ "status": "completed" | "revoked" }` or `DELETE` (= revoke).

**Milestone** — `POST /api/projects/{id}/milestones` `{ "title": "Design report", "dueDate": "2027-02-01" }` (worker assigned / admin). Student submit: `POST /api/milestones/{id}/submit` `{ "title": "Design report v1" }` → creates a `milestone` submission; DB moves the milestone to `submitted`.

**Review a submission** — `POST /api/submissions/{id}/review` `{ "decision": "approved" | "rejected" | "revision_requested" | "under_review" | "accepted", "feedback": "…≥10 chars…" }`. `accepted` = `approved`. Milestone status follows. `meta.warnings` lists any best-effort step that failed (see limitations).

**Upload (≤ 4 MB)** — `POST /api/documents/upload`, `multipart/form-data`: `file`, `projectId`, `submissionId` (optional), `category`.

**Upload (large)** — 1) `POST /api/documents/upload-url` `{ projectId, submissionId?, category, fileName, mimeType, size }` → `{ signedUrl, token, path, fileName, … }`; 2) browser `PUT`s the file to `signedUrl`; 3) `POST /api/documents` `{ projectId, submissionId?, category, filePath: path, fileName, mimeType, size }` registers metadata. `lib/api-client/client.js#uploadLargeFile` does all three.

**Download** — `GET /api/documents/{id}/download` → `{ "url": "<signed, 60 s>", "expiresInSeconds": 60, "fileName": "…" }`.

**Evaluation** — `POST /api/evaluations` `{ "projectId": "…", "evaluationType": "final", "scores": { "problem": 12, "design": 18, "implementation": 25, "testing": 12, "documentation": 8, "presentation": 9 }, "comments": "…≥15 chars…" }` → total (84/100) is computed server-side from the frontend rubric (maxima 15/20/30/15/10/10). Alternative: `marksObtained` + `totalMarks`. `PATCH /api/evaluations/{id}` creates the next revision (marks are immutable in the DB); `POST …/release` makes the current revision visible to students.

## Validation rules

Unknown body fields → `422`. Strings are trimmed and length-bounded; UUIDs, `YYYY-MM-DD` dates, enums (from DB CHECK lists in `lib/server/constants.js`), integers and number ranges are checked. Text lengths mirror the frontend forms where the DB is looser (project title ≥10, abstract 50–600, description ≥80, review/feedback comments ≥10, evaluation comment ≥15).

## Project lifecycle (enforced by DB triggers; pre-checked in the API)

`proposal_status`: draft → submitted → under_review → approved | rejected | revision_requested → (resubmit) submitted. `project_status` is derived (draft → pending_review → approved/rejected) and then moved by `POST /projects/{id}/status` to `in_progress | under_review | completed | cancelled`. Milestones: pending → in_progress → submitted → under_review → approved | revision_requested → completed; `overdue` is set only by the cron job. Submissions: submitted → under_review → approved | rejected | revision_requested.

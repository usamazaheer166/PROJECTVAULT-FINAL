# Student Workflow Report (Phase 3D)

Legend: ✅ wired to the real API and covered by automated tests with a **mocked** API · ⚠ partial · ❌ not available. **No workflow below has been run against a real Supabase project.**

| Workflow | Status | How it works / evidence |
|---|---|---|
| Load profile | ✅ | Viewer from the cookie session (auth module); dashboard welcome uses snapshot profile. |
| Update profile | ✅ (auth module) | Navbar **Profile** dialog → Server Action (`updateProfileAction`). Covered by auth tests (mock Supabase). |
| View team, teammates, supervisor | ✅ | `teams`/`team_members` via snapshot; leader from `member_role`. |
| Create team | ✅ | `POST /teams` → RPC `create_team` (atomic; current session, own department). Backend test: single RPC call, no direct inserts. UI disables "Create team" when already in a team. |
| Add teammate | ✅ | `POST /teams/:id/members {email}` → `find_student_by_email` then insert; DB trigger enforces max 4. Not-found / inactive / other department / yourself → **one identical 404** (`STUDENT_NOT_ELIGIBLE`). Button disabled unless you are the leader and the team has room. Per-user rate limit 15 per 10 min (in-memory, see security report). |
| Browse available projects | ❌ | The schema has no concept of "available projects" to browse; not invented. |
| Create/save proposal draft | ✅ | `POST /projects` creates a **draft**; "Save draft" is real. The draft id is kept so a failed upload never creates a duplicate. |
| Upload proposal file | ✅ (≤10 MB) | `.pdf/.doc/.docx` to private bucket via direct upload (≤4 MB) or signed URL; server magic-byte check (direct) / post-upload read-back check (signed). |
| Submit proposal | ✅ | `POST /projects/:id/submit` after confirmation dialog; redirect to the project. Success toast only after the server answered. |
| View proposal status | ✅ | `v_project_overview.ui_status` (pending / changes_requested / approved …). |
| Project details | ✅ | Description, team, supervisor, milestones, feedback, **evaluation card (new)**, documents with real signed-URL downloads. |
| Milestones & progress | ✅ | Weighted progress from the DB view; milestone list from `milestones` (weights from migration 033). Requires a supervisor to have planned milestones (supervisor planner, §Supervisor report). |
| Upload a milestone submission | ✅ | Record first (`POST /milestones/:id/submit`), then each file with `submissionId`. Partial failure: submission kept, error shown, **retry uploads only to the same submission** (tested). Files >4 MB use the signed-URL flow. |
| Submission history + download | ✅ (first file) | Status shown as accepted / under review / revision requested / rejected. A submission with several files downloads the first one only (**limitation**). |
| Supervisor feedback | ✅ | `feedback` rows, types mapped (approval / revision / comment). |
| Evaluation results | ✅ | Evaluation card on project detail; RLS exposes only **released** evaluations to students. |
| Notifications | ✅ | Snapshot list, mark-all-read (`POST /notifications/read-all`). Per-item read not wired. |

## Validation and messages
Client-side checks mirror the server (title ≥10, abstract 50–600, description ≥80, file required, e-mail shape, ≥1 file). Server validation errors (`422 details[]`) are mapped onto form fields (`fieldErrors`); other failures appear as the server's message. Nothing shows success before the server confirms.

## Not verified / limitations
Real RLS behaviour for students; real storage upload/download; signed-upload read-back against real Storage; behaviour with >1,000 rows (client shows a truncation notice); proposal re-submission after "changes requested" (API supports `PATCH` + `submit`, no UI for editing an existing proposal); unsaved evaluation/form state is lost on reload.

# Database → UI Adapter Report (Phase 3B)

Code: `lib/adapters/{status,entities,series,workspace,index}.js`. Pure functions, no I/O, no React; unit-tested (`qa/unit/adapters.test.js`) and contract-tested against the **actual migration constraints** (`qa/contract/frontend-db-contract.test.js`).

## Rules
Adapters relabel; they never change database semantics. Every mapper keeps the raw DB value (`db*` fields), falls back safely on unknown values and never throws.

## Vocabulary decisions
| Concern | DB | UI | Note |
|---|---|---|---|
| **A. Project status (BUG-001)** | `project_status` × `proposal_status` | `draft, pending, changes_requested, approved, in_progress, completed, rejected, cancelled` | The view `v_project_overview.ui_status` (migration 035) is used when present; `deriveProjectUiStatus` implements the same CASE as fallback (test checks the rule words match the SQL). `revision_requested → changes_requested`, `pending_review → pending`, `under_review → in_progress` |
| **B. Submission (BUG-002)** | `submitted, under_review, approved, rejected, revision_requested` | `under_review, accepted, rejected, revision_requested` | `approved` is *displayed* "accepted". Decisions go back as `approved`/`revision_requested`. DB `rejected` stays `rejected` (not conflated with revision) |
| **C. Feedback (BUG-003)** | `general, milestone, submission, revision_request, approval, final` | `approval, revision, comment` | `revision_request → revision`; the rest → `comment`. UI → DB: `revision→revision_request`, `comment→general` |
| **D. Accounts (BUG-004)** | `active, pending, suspended, deactivated` | the same four | No lossy "inactive". Badges added for suspended/deactivated; admin actions: Suspend / Activate / Reactivate |
| Milestones | 8 statuses | `pending, submitted, completed, revision_requested, overdue` | `in_progress→pending`, `under_review→submitted`, `approved/completed→completed` |
| Roles | `user, worker, admin` | `student, supervisor, admin` | 1:1 both ways |
| **E. Evaluation (product decision)** | **no draft state**; rows are immutable; `released_to_students` | `recorded` / `released` | see below |

## E. Evaluation "draft" — decision and limitation
The old UI offered *Save draft / Finalize*. The database cannot hold a draft (evaluations are immutable; edits are new revision rows) and students see only rows with `released_to_students = true`. I did **not** invent a status column. Instead:
- **Record evaluation** → `POST /api/evaluations` (staff-only, immutable revision).
- **Save new revision** → `PATCH /api/evaluations/:id` (inserts the next revision).
- **Release to team** → `POST /api/evaluations/:id/release` (irreversible; confirmation dialog).
- Released evaluations are read-only in the form.
**Limitation:** a half-finished evaluation cannot be parked server-side; the form keeps unsaved scores in browser memory only (lost on reload). If a true draft is required, it needs a new forward-only migration (e.g. `evaluations.is_draft` + RLS/trigger changes) and is **not** part of Phase 3.

## Other fixes delivered with the adapter work
- **BUG-012** `formatDate` returns "—" for invalid input (was RangeError).
- **BUG-010** shared strict e-mail rule `lib/email.js` used by the UI (`EMAIL_PATTERN`), auth Server Actions and the API validator; rejects `a@b..com`, empty labels, leading/trailing dots/hyphens, 1-letter TLDs.
- `getMilestones(undefined)` returns nothing (cannot leak other projects' milestones).
- Chart series are **derived from real rows** (`activitySeries`, `progressSeries`), not stored.

## Contract suite
`qa/contract` now **18/18** (was 6/11). The five former failures: 4 vocabulary mismatches → adapter tests; draft state → test asserts the DB has none and that the UI does not offer "Save draft/Finalize".

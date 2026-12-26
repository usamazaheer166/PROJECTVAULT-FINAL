/**
 * Database vocabulary  <->  UI vocabulary. The ONLY place where the two are translated.
 * Rule: adapters never change database semantics; they relabel for display and translate UI intents into DB values.
 * Every mapper keeps the raw DB value available to callers (see entities.js `db*` fields) and falls back safely on
 * values it does not know (never throws, never invents a state).
 */

/* ---- roles --------------------------------------------------------------------------------------------------- */
const ROLE_TO_UI = { user: "student", worker: "supervisor", admin: "admin" };
export const ROLE_TO_DB = { student: "user", supervisor: "worker", admin: "admin" };
export const uiRole = (dbRole) => ROLE_TO_UI[dbRole] || "student";

/* ---- projects (BUG-001) ----------------------------------------------------------------------------------------
 * Same rule as the SQL view v_project_overview.ui_status (migration 035); the view value wins when present.
 *   proposal_status = revision_requested -> changes_requested | project_status = pending_review -> pending
 *   in_progress | under_review -> in_progress | everything else passes through (draft, approved, rejected, completed, cancelled)
 */
export function deriveProjectUiStatus({ project_status: ps, proposal_status: pr } = {}) {
  if (pr === "revision_requested") return "changes_requested";
  if (ps === "pending_review") return "pending";
  if (ps === "in_progress" || ps === "under_review") return "in_progress";
  return ps || "draft";
}
export const uiProjectStatus = (row = {}, overview = null) => overview?.ui_status || deriveProjectUiStatus(row);

/** UI "decision" -> API action on /api/projects/:id/review (see lib/services/projects.service.js DECISION_MAP). */
export const PROPOSAL_DECISION_TO_API = { approve: "approve", changes: "request_revision", reject: "reject" };

/* ---- submissions (BUG-002) ----------------------------------------------------------------------------------------
 * DB: submitted | under_review | approved | rejected | revision_requested.
 * UI: under_review | accepted | revision_requested | rejected. DB "approved" is shown as "accepted" (display only).
 */
const SUBMISSION_TO_UI = { submitted: "under_review", under_review: "under_review", approved: "accepted", rejected: "rejected", revision_requested: "revision_requested" };
export const uiSubmissionStatus = (s) => SUBMISSION_TO_UI[s] || "under_review";
const SUBMISSION_DECISION_TO_DB = { accepted: "approved", approved: "approved", revision_requested: "revision_requested", rejected: "rejected", under_review: "under_review" };
export const submissionDecisionToDb = (d) => SUBMISSION_DECISION_TO_DB[d] || null;

/* ---- feedback (BUG-003) -------------------------------------------------------------------------------------------
 * DB: general | milestone | submission | revision_request | approval | final.  UI: approval | revision | comment.
 */
const FEEDBACK_TO_UI = { approval: "approval", revision_request: "revision" };
export const uiFeedbackType = (t) => FEEDBACK_TO_UI[t] || "comment";
const FEEDBACK_TO_DB = { approval: "approval", revision: "revision_request", comment: "general" };
export const feedbackTypeToDb = (t) => FEEDBACK_TO_DB[t] || "general";

/* ---- accounts (BUG-004) -------------------------------------------------------------------------------------------
 * DB: active | pending | suspended | deactivated. The UI keeps all four distinct (no lossy "inactive").
 */
export const USER_STATUSES = ["active", "pending", "suspended", "deactivated"];
export const uiUserStatus = (s) => (USER_STATUSES.includes(s) ? s : "pending");

/* ---- milestones ---------------------------------------------------------------------------------------------------
 * DB: pending | in_progress | submitted | under_review | approved | revision_requested | overdue | completed.
 */
const MILESTONE_TO_UI = {
  pending: "pending", in_progress: "pending", submitted: "submitted", under_review: "submitted",
  approved: "completed", completed: "completed", revision_requested: "revision_requested", overdue: "overdue",
};
export const uiMilestoneStatus = (s) => MILESTONE_TO_UI[s] || "pending";

/* ---- evaluations ---------------------------------------------------------------------------------------------------
 * The database has NO draft state: an evaluation row is immutable once written (revisions are new rows) and students
 * see it only after `released_to_students` flips to true. Product decision (documented in DATABASE_UI_ADAPTER_REPORT.md):
 *   released_to_students = false -> "recorded"  (saved, visible to staff only)      [replaces the UI's old "draft"]
 *   released_to_students = true  -> "released"  (visible to the student)             [replaces "finalized"]
 */
export const uiEvaluationStatus = (released) => (released ? "released" : "recorded");

/* ---- notifications ------------------------------------------------------------------------------------------------- */
export const uiNotificationKind = (t) => t || "system";

/**
 * Enumerations copied from the CHECK constraints in supabase/migrations (see API_DATABASE_DEPENDENCIES.md).
 * Do not add values here that the database does not allow.
 */
export const ROLES = Object.freeze({ ADMIN: "admin", WORKER: "worker", USER: "user" });
export const ROLE_VALUES = ["admin", "worker", "user"];

export const ACCOUNT_STATUSES = ["active", "pending", "suspended", "deactivated"];
export const DEPARTMENT_STATUSES = ["active", "inactive"];
export const SESSION_STATUSES = ["upcoming", "current", "completed", "archived"];
export const TEAM_STATUSES = ["forming", "active", "locked", "disbanded"];
export const MEMBER_STATUSES = ["active", "left", "removed"];
export const PROPOSAL_STATUSES = ["draft", "submitted", "under_review", "approved", "rejected", "revision_requested"];
export const PROJECT_STATUSES = ["draft", "pending_review", "approved", "rejected", "in_progress", "under_review", "completed", "cancelled"];
export const PRIORITIES = ["low", "medium", "high"];
export const REVIEW_STATUSES = ["under_review", "approved", "rejected", "revision_requested"];
export const ASSIGNMENT_STATUSES = ["active", "completed", "reassigned", "revoked"];
export const MILESTONE_STATUSES = ["pending", "in_progress", "submitted", "under_review", "approved", "revision_requested", "overdue", "completed"];
export const SUBMISSION_TYPES = ["milestone", "final_project", "proposal", "other"];
export const SUBMISSION_STATUSES = ["submitted", "under_review", "approved", "rejected", "revision_requested"];
export const DOCUMENT_CATEGORIES = ["proposal", "milestone_report", "final_report", "source_code", "presentation", "supporting", "other"];
export const FEEDBACK_TYPES = ["general", "milestone", "submission", "revision_request", "approval", "final"];
export const EVALUATION_TYPES = ["milestone", "final"];
export const NOTIFICATION_TYPES = ["project_update", "proposal_decision", "supervisor_feedback", "milestone_deadline", "submission_update", "evaluation", "assignment", "system"];

/** Mirrors private.milestone_transition_allowed (migration 021). `overdue` is job-only and never settable here. */
export const MILESTONE_TRANSITIONS = {
  pending: ["in_progress", "submitted"],
  in_progress: ["submitted"],
  submitted: ["under_review", "approved", "revision_requested"],
  under_review: ["approved", "revision_requested"],
  revision_requested: ["in_progress", "submitted"],
  approved: ["completed", "revision_requested"],
  overdue: ["in_progress", "submitted"],
  completed: [],
};

/** Mirrors private.submission_transition_allowed (migration 021). */
export const SUBMISSION_TRANSITIONS = {
  submitted: ["under_review", "approved", "rejected", "revision_requested"],
  under_review: ["approved", "rejected", "revision_requested"],
  approved: [], rejected: [], revision_requested: [],
};

/** Phase-2 project status changes that may be set directly (DATABASE_HANDOFF.md §9, migration 020). */
export const DIRECT_PROJECT_STATUSES = ["in_progress", "under_review", "completed", "cancelled"];

/** Evaluation rubric defined by the frontend (mirrored in lib/ui-constants.js EVALUATION_CRITERIA, 15/20/30/15/10/10 = 100). */
export const EVALUATION_RUBRIC = Object.freeze({
  problem: 15, design: 20, implementation: 30, testing: 15, documentation: 10, presentation: 10,
});
export const EVALUATION_RUBRIC_TOTAL = Object.values(EVALUATION_RUBRIC).reduce((a, b) => a + b, 0);

/** Storage buckets and limits (migration 026). Bucket names are verified from the migration, not assumed. */
export const BUCKETS = Object.freeze({
  documents: { name: "project-documents", maxBytes: 26214400 },
  submissions: { name: "project-submissions", maxBytes: 52428800 },
});

export const MIME_BY_EXT = Object.freeze({
  pdf: ["application/pdf"],
  doc: ["application/msword"],
  docx: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  ppt: ["application/vnd.ms-powerpoint"],
  pptx: ["application/vnd.openxmlformats-officedocument.presentationml.presentation"],
  xls: ["application/vnd.ms-excel"],
  xlsx: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  txt: ["text/plain"],
  png: ["image/png"],
  jpg: ["image/jpeg"],
  jpeg: ["image/jpeg"],
  zip: ["application/zip", "application/x-zip-compressed"],
  mp4: ["video/mp4"],
});
/** Buckets: project-documents does NOT allow zip or mp4 (migrations 026 & 032). */
export const BLOCKED_EXT_BY_BUCKET = Object.freeze({ "project-documents": ["zip", "mp4"], "project-submissions": [] });

import {
  uiRole, uiProjectStatus, uiSubmissionStatus, uiFeedbackType, uiUserStatus, uiMilestoneStatus, uiEvaluationStatus,
} from "./status.js";

const dateOnly = (v) => (v ? String(v).slice(0, 10) : null);

export function formatBytes(n) {
  const v = Number(n);
  if (!Number.isFinite(v) || v < 0) return "—";
  if (v < 1024) return `${v} B`;
  if (v < 1024 * 1024) return `${(v / 1024).toFixed(1)} KB`;
  return `${(v / (1024 * 1024)).toFixed(1)} MB`;
}

export function toUser(row, deptById = new Map()) {
  return {
    id: row.id, name: row.full_name, email: row.email, role: uiRole(row.role), dbRole: row.role,
    department: deptById.get(row.department_id)?.department_name || null, departmentId: row.department_id || null,
    status: uiUserStatus(row.account_status), dbStatus: row.account_status,
    joinedAt: dateOnly(row.created_at), regNo: row.registration_number || null, phone: row.phone || null,
    designation: row.designation || null, expertise: Array.isArray(row.expertise) ? row.expertise : [],
    capacity: row.supervision_capacity ?? null,
  };
}

export function toDocument(d) {
  return { id: d.id, name: d.file_name, type: d.file_type, size: formatBytes(d.file_size), sizeBytes: Number(d.file_size), uploadedAt: d.created_at, category: d.document_category, submissionId: d.submission_id || null, uploadedBy: d.uploaded_by };
}

export function toProject(row, overview, documents = []) {
  const progress = Number(overview?.progress);
  return {
    id: row.id, title: row.project_title, code: row.project_code, abstract: row.abstract || "", description: row.description || "",
    category: row.category || "", status: uiProjectStatus(row, overview), dbProjectStatus: row.project_status, dbProposalStatus: row.proposal_status,
    proposalRevision: row.proposal_revision, teamId: row.team_id, supervisorId: row.assigned_supervisor_id || null,
    progress: Number.isFinite(progress) ? Math.max(0, Math.min(100, progress)) : 0,
    createdAt: row.created_at, updatedAt: row.updated_at, dueDate: dateOnly(overview?.due_date ?? row.expected_completion_date),
    delayed: Boolean(overview?.is_delayed), milestonesTotal: Number(overview?.milestones_total || 0), milestonesCompleted: Number(overview?.milestones_completed || 0),
    nextDueDate: dateOnly(overview?.next_due_date), departmentId: row.department_id,
    documents: documents.filter((d) => !d.submissionId),
  };
}

export function toTeam(team, members, projectId = null) {
  const active = members.filter((m) => m.team_id === team.id && m.status === "active");
  return {
    id: team.id, name: team.team_name, code: team.team_code, status: team.status,
    leaderId: active.find((m) => m.member_role === "leader")?.student_id || team.created_by,
    memberIds: active.map((m) => m.student_id), projectId, createdAt: team.created_at, departmentId: team.department_id,
  };
}

export function toMilestone(m) {
  return {
    id: m.id, projectId: m.project_id, title: m.milestone_title, description: m.description || "", number: m.milestone_number,
    dueDate: dateOnly(m.due_date), completedAt: dateOnly(m.completion_date), weight: Number(m.weight_percentage || 0),
    status: uiMilestoneStatus(m.milestone_status), dbStatus: m.milestone_status, completion: Number(m.completion_percentage || 0),
  };
}

export function toSubmission(s, documents = []) {
  const files = documents.filter((d) => d.submissionId === s.id);
  return {
    id: s.id, projectId: s.project_id, milestoneId: s.milestone_id || null, title: s.title, description: s.description || "",
    fileName: files[0]?.name || "—", fileSize: files[0]?.size || "—", files, submittedBy: s.submitted_by, submittedAt: s.submitted_at,
    status: uiSubmissionStatus(s.submission_status), dbStatus: s.submission_status, version: s.revision_number, type: s.submission_type,
    reviewedAt: s.reviewed_at || null, reviewedBy: s.reviewed_by || null,
  };
}

export function toFeedback(f) {
  return {
    id: f.id, projectId: f.project_id, milestoneId: f.milestone_id || null, submissionId: f.submission_id || null,
    authorId: f.supervisor_id, studentId: f.student_id || null, type: uiFeedbackType(f.feedback_type), dbType: f.feedback_type,
    comment: f.feedback_text, supersedesId: f.supersedes_id || null, edited: Boolean(f.supersedes_id), createdAt: f.created_at,
  };
}

export function toEvaluation(e) {
  const scores = e.criteria_scores && typeof e.criteria_scores === "object" ? { ...e.criteria_scores } : null;
  return {
    id: e.id, projectId: e.project_id, milestoneId: e.milestone_id || null, evaluatorId: e.evaluator_id, type: e.evaluation_type,
    scores, total: Number(e.marks_obtained), outOf: Number(e.total_marks), comments: e.comments || "",
    status: uiEvaluationStatus(e.released_to_students), released: Boolean(e.released_to_students),
    evaluatedAt: e.evaluation_date || dateOnly(e.created_at), revision: e.revision_number,
  };
}

export function toActivity(a) {
  return { id: a.id, actorId: a.actor_id || null, type: a.activity_type, message: a.message, projectId: a.project_id, createdAt: a.created_at };
}

export function toNotification(n) {
  return { id: n.id, title: n.title, body: n.message, createdAt: n.created_at, read: Boolean(n.is_read), type: n.notification_type, projectId: n.related_project_id || null };
}

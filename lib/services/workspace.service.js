import { assertDb } from "../server/errors.js";

/**
 * Read model for the dashboards: ONE bounded snapshot of everything the caller may see, loaded with the caller's own
 * cookie-session client, so Row Level Security decides every row (students only see their team's data, supervisors only
 * their assignments, unreleased evaluations stay hidden from students, admins see all). Derived values come from the
 * database views of migration 035 (v_project_overview, v_project_activity, v_supervisor_load), not from client-side math.
 * Nothing here accepts client-supplied ids; the caller is ctx.user.
 *
 * Collections are capped at LIMIT rows each; `truncated` names any collection that hit the cap so the UI can say so
 * instead of silently showing partial data.
 */
export const WORKSPACE_LIMIT = 1000;

const COLS = {
  profiles: "id, full_name, email, role, department_id, registration_number, account_status, created_at, designation, expertise, supervision_capacity, phone",
  departments: "id, department_name, department_code, status",
  academic_sessions: "id, session_name, status, start_date, end_date",
  teams: "id, team_name, team_code, status, department_id, academic_session_id, created_by, created_at",
  team_members: "id, team_id, student_id, member_role, status, joined_at",
  projects: "id, project_title, project_code, abstract, description, category, team_id, assigned_supervisor_id, project_status, proposal_status, proposal_revision, department_id, expected_completion_date, created_at, updated_at",
  v_project_overview: "project_id, ui_status, progress, milestones_total, milestones_completed, next_due_date, is_delayed, due_date",
  milestones: "id, project_id, milestone_title, description, milestone_number, due_date, completion_date, weight_percentage, milestone_status, completion_percentage",
  submissions: "id, project_id, milestone_id, submitted_by, submission_type, title, description, submission_status, revision_number, submitted_at, reviewed_by, reviewed_at",
  documents: "id, project_id, submission_id, uploaded_by, file_name, file_type, mime_type, file_size, document_category, bucket_name, created_at",
  feedback: "id, project_id, milestone_id, submission_id, supervisor_id, student_id, feedback_text, feedback_type, supersedes_id, created_at",
  evaluations: "id, project_id, milestone_id, evaluator_id, evaluation_type, marks_obtained, total_marks, comments, evaluation_date, revision_number, is_current, released_to_students, criteria_scores, created_at",
  v_project_activity: "id, project_id, actor_id, activity_type, message, created_at",
  notifications: "id, title, message, notification_type, related_project_id, related_submission_id, is_read, created_at",
  v_supervisor_load: "supervisor_id, active_projects, supervision_capacity",
  supervisor_assignments: "id, project_id, supervisor_id, assignment_status, assigned_at",
};

export async function getWorkspace(ctx) {
  const db = ctx.supabase;
  const sel = (table, build) => {
    let q = db.from(table).select(COLS[table]);
    if (build) q = build(q);
    return q.limit(WORKSPACE_LIMIT);
  };
  const jobs = {
    profiles: sel("profiles", (q) => q.order("created_at", { ascending: false })),
    departments: sel("departments", (q) => q.order("department_name")),
    academic_sessions: sel("academic_sessions", (q) => q.order("start_date", { ascending: false })),
    teams: sel("teams", (q) => q.order("created_at", { ascending: false })),
    team_members: sel("team_members"),
    projects: sel("projects", (q) => q.order("created_at", { ascending: false })),
    v_project_overview: sel("v_project_overview"),
    milestones: sel("milestones", (q) => q.order("milestone_number")),
    submissions: sel("submissions", (q) => q.order("submitted_at", { ascending: false })),
    documents: sel("documents", (q) => q.order("created_at", { ascending: false })),
    feedback: sel("feedback", (q) => q.order("created_at", { ascending: false })),
    evaluations: sel("evaluations", (q) => q.eq("is_current", true).order("created_at", { ascending: false })),
    v_project_activity: db.from("v_project_activity").select(COLS.v_project_activity).order("created_at", { ascending: false }).limit(100),
    notifications: db.from("notifications").select(COLS.notifications).eq("recipient_id", ctx.user.id).order("created_at", { ascending: false }).limit(50),
  };
  if (ctx.role === "admin") jobs.v_supervisor_load = sel("v_supervisor_load");
  jobs.supervisor_assignments = sel("supervisor_assignments", (q) => q.eq("assignment_status", "active"));

  const names = Object.keys(jobs);
  const results = await Promise.all(names.map((n) => jobs[n]));
  const data = { role: ctx.role, userId: ctx.user.id, generatedAt: new Date().toISOString(), truncated: [] };
  names.forEach((n, i) => {
    const rows = assertDb(results[i], `Loading ${n}`).data || [];
    data[n] = rows;
    if (rows.length >= WORKSPACE_LIMIT && n !== "notifications" && n !== "v_project_activity") data.truncated.push(n);
  });
  if (!data.v_supervisor_load) data.v_supervisor_load = [];
  return data;
}

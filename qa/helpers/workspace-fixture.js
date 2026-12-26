// Realistic GET /api/workspace payload (DB-shaped rows) for adapter and component tests.
// Test data only: it lives under qa/ and is never imported by application code.
export const rawWorkspace = () => ({
  userId: "u-student", role: "user", generatedAt: "2026-12-01T00:00:00Z", truncated: [],
  departments: [{ id: "d1", department_name: "Computer Science", status: "active" }],
  academic_sessions: [{ id: "s1", session_name: "FYP 2026-27", status: "current" }],
  profiles: [
    { id: "u-admin", full_name: "Admin Adeel", email: "adeel@uni.edu.pk", role: "admin", account_status: "active", created_at: "2026-01-01T00:00:00Z" },
    { id: "u-student", full_name: "Sara Ali", email: "sara@uni.edu.pk", role: "user", department_id: "d1", registration_number: "CS-101", account_status: "active", created_at: "2026-09-01T10:00:00Z" },
    { id: "u-mate", full_name: "Omar Khan", email: "omar@uni.edu.pk", role: "user", department_id: "d1", account_status: "suspended", created_at: "2026-09-02T10:00:00Z" },
    { id: "u-sup", full_name: "Dr. Noor", email: "noor@uni.edu.pk", role: "worker", department_id: "d1", account_status: "active", created_at: "2026-08-01T00:00:00Z", designation: "Professor", expertise: ["AI", "IoT"], supervision_capacity: 4 },
  ],
  teams: [{ id: "t1", team_name: "Team Nova", team_code: "T-1", status: "active", department_id: "d1", created_by: "u-student", created_at: "2026-09-05T00:00:00Z" }],
  team_members: [
    { id: "m1", team_id: "t1", student_id: "u-student", member_role: "leader", status: "active" },
    { id: "m2", team_id: "t1", student_id: "u-mate", member_role: "member", status: "active" },
    { id: "m3", team_id: "t1", student_id: "u-gone", member_role: "member", status: "left" },
  ],
  projects: [
    { id: "p1", project_title: "Smart Farm: IoT", project_code: "P-1", abstract: "abs", description: "desc", category: "Internet of Things", team_id: "t1", assigned_supervisor_id: "u-sup", project_status: "in_progress", proposal_status: "approved", proposal_revision: 1, department_id: "d1", expected_completion_date: "2027-05-30", created_at: "2026-09-10T00:00:00Z", updated_at: "2026-11-01T00:00:00Z" },
    { id: "p0", project_title: "Old idea", team_id: "t1", project_status: "draft", proposal_status: "revision_requested", created_at: "2026-08-10T00:00:00Z" },
  ],
  v_project_overview: [{ project_id: "p1", ui_status: "in_progress", progress: 42.5, milestones_total: 4, milestones_completed: 2, next_due_date: "2026-12-30", is_delayed: true, due_date: "2027-05-30" }],
  milestones: [
    { id: "ms1", project_id: "p1", milestone_title: "Proposal", milestone_number: 1, due_date: "2026-10-15", completion_date: "2026-10-12", weight_percentage: 25, milestone_status: "approved", completion_percentage: 100 },
    { id: "ms2", project_id: "p1", milestone_title: "Design", milestone_number: 2, due_date: "2026-11-30", weight_percentage: 25, milestone_status: "submitted", completion_percentage: 60 },
    { id: "ms3", project_id: "p1", milestone_title: "Build", milestone_number: 3, due_date: "2027-02-28", weight_percentage: 50, milestone_status: "in_progress", completion_percentage: 0 },
  ],
  submissions: [
    { id: "sb1", project_id: "p1", milestone_id: "ms1", submitted_by: "u-student", title: "Proposal doc", submission_status: "approved", revision_number: 2, submission_type: "milestone", submitted_at: "2026-10-10T00:00:00Z", reviewed_at: "2026-10-12T00:00:00Z" },
    { id: "sb2", project_id: "p1", milestone_id: "ms2", submitted_by: "u-mate", title: "Design doc", submission_status: "submitted", revision_number: 1, submission_type: "milestone", submitted_at: "2026-11-29T00:00:00Z" },
  ],
  documents: [
    { id: "dc1", project_id: "p1", submission_id: "sb1", uploaded_by: "u-student", file_name: "proposal.pdf", file_type: "pdf", mime_type: "application/pdf", file_size: 2_621_440, document_category: "milestone_report", created_at: "2026-10-10T00:00:00Z" },
    { id: "dc2", project_id: "p1", submission_id: null, uploaded_by: "u-student", file_name: "initial.docx", file_type: "docx", file_size: 1024, document_category: "proposal", created_at: "2026-09-10T00:00:00Z" },
  ],
  feedback: [
    { id: "f1", project_id: "p1", milestone_id: "ms1", supervisor_id: "u-sup", feedback_text: "Good", feedback_type: "approval", created_at: "2026-10-12T00:00:00Z" },
    { id: "f2", project_id: "p1", supervisor_id: "u-sup", feedback_text: "Fix X", feedback_type: "revision_request", created_at: "2026-11-01T00:00:00Z" },
    { id: "f3", project_id: "p1", supervisor_id: "u-sup", feedback_text: "FYI", feedback_type: "general", created_at: "2026-11-02T00:00:00Z" },
  ],
  evaluations: [
    { id: "e1", project_id: "p1", evaluator_id: "u-sup", evaluation_type: "final", marks_obtained: 75, total_marks: 100, comments: "ok", criteria_scores: { problem: 12, design: 15, implementation: 22, testing: 11, documentation: 8, presentation: 7 }, released_to_students: false, revision_number: 1, created_at: "2026-11-20T00:00:00Z" },
    { id: "e2", project_id: "p1", evaluator_id: "u-sup", evaluation_type: "milestone", marks_obtained: 40, total_marks: 50, released_to_students: true, revision_number: 1, created_at: "2026-10-20T00:00:00Z" },
  ],
  v_project_activity: [{ id: "a1", project_id: "p1", actor_id: "u-student", activity_type: "submission", message: "submitted Proposal doc", created_at: "2026-10-10T00:00:00Z" }],
  notifications: [{ id: "n1", title: "Reviewed", message: "Your submission was approved", notification_type: "review", is_read: false, created_at: "2026-10-12T00:00:00Z" }],
  v_supervisor_load: [{ supervisor_id: "u-sup", active_projects: 3, supervision_capacity: 4 }],
  supervisor_assignments: [{ id: "as1", project_id: "p1", supervisor_id: "u-sup", assignment_status: "active" }],
});


/** Same data, seen by another role (RLS would scope rows; the fixture is already the superset a supervisor/admin may see). */
export const rawAs = (userId, role) => ({ ...rawWorkspace(), userId, role });

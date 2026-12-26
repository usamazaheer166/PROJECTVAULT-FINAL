/**
 * Dashboard statistics. Every number is computed from database rows visible to the caller (RLS-scoped client);
 * nothing is hardcoded. Counts use `head: true` (no rows transferred). Group counts run as parallel head queries over
 * small enumerations (8 statuses, active departments, non-archived sessions). For very large installs, replace with
 * a SQL view/RPC (documented in API_DATABASE_DEPENDENCIES.md).
 */
import { assertDb } from "../server/errors.js";
import { PROJECT_STATUSES } from "../server/constants.js";

const count = async (query, ctx = "Counting") => assertDb(await query, ctx).count ?? 0;
const head = (q) => q.select("id", { count: "exact", head: true });
const today = () => new Date().toISOString().slice(0, 10);

export async function studentDashboard(ctx) {
  const db = ctx.supabase;
  const projects = assertDb(await db.from("projects").select("id, project_title, project_code, project_status, proposal_status, team_id, expected_completion_date").order("created_at", { ascending: false }).limit(50), "Loading projects").data || [];
  const ids = projects.map((p) => p.id);
  const active = projects.filter((p) => ["approved", "in_progress", "under_review"].includes(p.project_status));
  const base = { projects: { total: projects.length, active: active.length, items: projects.slice(0, 10) } };
  if (!ids.length) {
    return { ...base, milestones: { completed: 0, pending: 0, overdue: 0, next: null }, recentSubmissions: [], recentFeedback: [], unreadNotifications: await count(head(db.from("notifications")).eq("recipient_id", ctx.user.id).eq("is_read", false)) };
  }
  const ms = (extra) => extra(head(db.from("milestones")).in("project_id", ids));
  const [completed, pending, overdue, next, submissions, feedback, unread, team] = await Promise.all([
    count(ms((q) => q.in("milestone_status", ["approved", "completed"]))),
    count(ms((q) => q.in("milestone_status", ["pending", "in_progress", "submitted", "under_review", "revision_requested"]))),
    count(ms((q) => q.eq("milestone_status", "overdue"))),
    db.from("milestones").select("id, project_id, milestone_title, due_date, milestone_status").in("project_id", ids)
      .in("milestone_status", ["pending", "in_progress", "revision_requested", "overdue"]).order("due_date", { ascending: true }).limit(1),
    db.from("submissions").select("id, project_id, title, submission_type, submission_status, submitted_at").in("project_id", ids).order("submitted_at", { ascending: false }).limit(5),
    db.from("feedback").select("id, project_id, feedback_text, feedback_type, created_at").in("project_id", ids).order("created_at", { ascending: false }).limit(5),
    count(head(db.from("notifications")).eq("recipient_id", ctx.user.id).eq("is_read", false)),
    Promise.resolve(null),
  ]);
  void team;
  return {
    ...base,
    milestones: { completed, pending, overdue, next: assertDb(next, "Loading next milestone").data?.[0] || null },
    recentSubmissions: assertDb(submissions, "Loading submissions").data || [],
    recentFeedback: assertDb(feedback, "Loading feedback").data || [],
    unreadNotifications: unread,
  };
}

export async function supervisorDashboard(ctx) {
  const db = ctx.supabase;
  const me = ctx.user.id;
  const assigned = assertDb(await db.from("projects").select("id, project_title, project_code, project_status, proposal_status, team_id").eq("assigned_supervisor_id", me).order("updated_at", { ascending: false }).limit(100), "Loading assigned projects").data || [];
  const ids = assigned.map((p) => p.id);
  const unread = count(head(db.from("notifications")).eq("recipient_id", me).eq("is_read", false));
  if (!ids.length) return { assignedProjects: { total: 0, items: [] }, pendingProposalReviews: 0, pendingSubmissions: 0, upcomingMilestones: [], recentActivity: [], unreadNotifications: await unread };
  const [pendingProposals, pendingSubs, upcoming, recent, unreadN] = await Promise.all([
    count(head(db.from("projects")).eq("assigned_supervisor_id", me).in("proposal_status", ["submitted", "under_review"])),
    count(head(db.from("submissions")).in("project_id", ids).in("submission_status", ["submitted", "under_review"])),
    db.from("milestones").select("id, project_id, milestone_title, due_date, milestone_status").in("project_id", ids)
      .in("milestone_status", ["pending", "in_progress", "revision_requested", "overdue"]).gte("due_date", today()).order("due_date", { ascending: true }).limit(10),
    db.from("submissions").select("id, project_id, title, submission_type, submission_status, submitted_at, submitter:profiles!submissions_submitted_by_fkey(id, full_name)").in("project_id", ids).order("submitted_at", { ascending: false }).limit(10),
    unread,
  ]);
  return {
    assignedProjects: { total: assigned.length, items: assigned.slice(0, 20) },
    pendingProposalReviews: pendingProposals, pendingSubmissions: pendingSubs,
    upcomingMilestones: assertDb(upcoming, "Loading milestones").data || [],
    recentActivity: assertDb(recent, "Loading activity").data || [],
    unreadNotifications: unreadN,
  };
}

export async function adminDashboard(ctx) {
  const db = ctx.supabase;
  const [depts, sessions] = await Promise.all([
    db.from("departments").select("id, department_name, department_code").eq("status", "active"),
    db.from("academic_sessions").select("id, session_name, status").neq("status", "archived"),
  ]);
  const deptRows = assertDb(depts, "Loading departments").data || [];
  const sessionRows = assertDb(sessions, "Loading sessions").data || [];
  const [users, students, supervisors, admins, totalProjects, pendingReviews, approvedUnassigned, byStatus, byDept, bySession, delayed, unread] = await Promise.all([
    count(head(db.from("profiles"))),
    count(head(db.from("profiles")).eq("role", "user")),
    count(head(db.from("profiles")).eq("role", "worker")),
    count(head(db.from("profiles")).eq("role", "admin")),
    count(head(db.from("projects"))),
    count(head(db.from("projects")).in("proposal_status", ["submitted", "under_review"])),
    count(head(db.from("projects")).eq("project_status", "approved").is("assigned_supervisor_id", null)),
    Promise.all(PROJECT_STATUSES.map(async (s) => [s, await count(head(db.from("projects")).eq("project_status", s))])),
    Promise.all(deptRows.map(async (d) => ({ ...d, projects: await count(head(db.from("projects")).eq("department_id", d.id)) }))),
    Promise.all(sessionRows.map(async (s) => ({ ...s, projects: await count(head(db.from("projects")).eq("academic_session_id", s.id)) }))),
    count(head(db.from("milestones")).eq("milestone_status", "overdue")),
    count(head(db.from("notifications")).eq("recipient_id", ctx.user.id).eq("is_read", false)),
  ]);
  return {
    users: { total: users, students, supervisors, admins },
    projects: { total: totalProjects, byStatus: Object.fromEntries(byStatus), pendingReviews, approvedAwaitingSupervisor: approvedUnassigned },
    departments: byDept.map((d) => ({ id: d.id, name: d.department_name, code: d.department_code, projects: d.projects })),
    academicSessions: bySession.map((s) => ({ id: s.id, name: s.session_name, status: s.status, projects: s.projects })),
    overdueMilestones: delayed,
    unreadNotifications: unread,
  };
}

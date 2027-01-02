/**
 * Role-Aware Authorized Context Retriever (Lightweight DB RAG).
 *
 * SECURITY INVARIANT:
 * Always queries PostgreSQL exclusively through `ctx.supabase` (the caller's
 * authenticated RLS-scoped client) — NEVER the service-role client.
 * Never returns credentials, storage paths, tokens, or unauthorized users' PII.
 */

const todayStr = () => new Date().toISOString().slice(0, 10);

function safeList(res) {
  return res && !res.error && Array.isArray(res.data) ? res.data : [];
}

async function retrieveStudentContext(ctx) {
  const db = ctx.supabase;
  const uid = ctx.user.id;
  const today = todayStr();

  const [teamsR, membersR, projectsR, overviewR, milestonesR, subsR, evalsR, notifR] = await Promise.all([
    db.from("teams").select("id, team_name, team_code, status").limit(10),
    db.from("team_members").select("team_id, student_id, member_role, status, student:profiles!team_members_student_id_fkey(full_name)").eq("status", "active").limit(20),
    db.from("projects").select("id, project_title, project_code, category, project_status, proposal_status, proposal_revision, team_id, assigned_supervisor_id, expected_completion_date, supervisor:profiles!projects_assigned_supervisor_id_fkey(full_name, designation)").limit(10),
    db.from("v_project_overview").select("project_id, ui_status, progress, milestones_total, milestones_completed, next_due_date, is_delayed, due_date").limit(10),
    db.from("milestones").select("project_id, milestone_title, due_date, weight_percentage, milestone_status, completion_percentage").order("due_date", { ascending: true }).limit(20),
    db.from("submissions").select("project_id, title, submission_type, submission_status, revision_number, submitted_at").order("submitted_at", { ascending: false }).limit(10),
    db.from("evaluations").select("project_id, evaluation_type, marks_obtained, total_marks, comments, released_to_students, evaluation_date").eq("is_current", true).eq("released_to_students", true).limit(10),
    db.from("notifications").select("id, title, notification_type, is_read, created_at").eq("recipient_id", uid).eq("is_read", false).limit(10),
  ]);

  const teams = safeList(teamsR);
  const members = safeList(membersR);
  const projects = safeList(projectsR);
  const overviewMap = new Map(safeList(overviewR).map((o) => [o.project_id, o]));
  const milestones = safeList(milestonesR);
  const subs = safeList(subsR);
  const evals = safeList(evalsR);
  const unreadNotifs = safeList(notifR);

  // Also load Collaboration Workspace summary if migration 041 is installed (graceful skip otherwise)
  let tasks = [];
  let meetings = [];
  if (projects.length > 0) {
    const projectIds = projects.map((p) => p.id);
    const [tasksR, meetingsR] = await Promise.all([
      db.from("project_tasks").select("project_id, title, status, priority, due_date, assignee_id").in("project_id", projectIds).limit(50),
      db.from("team_meetings").select("project_id, title, scheduled_at, status").in("project_id", projectIds).gte("scheduled_at", new Date().toISOString()).order("scheduled_at", { ascending: true }).limit(8),
    ]);
    tasks = safeList(tasksR);
    meetings = safeList(meetingsR);
  }

  const lines = [
    `Date Today: ${today}`,
    `Student Profile: ${ctx.profile?.full_name || "Student"}${ctx.profile?.registration_number ? ` (Reg: ${ctx.profile.registration_number})` : ""}`,
    `Unread Notifications: ${unreadNotifs.length}`,
  ];

  if (teams.length === 0) {
    lines.push("Teams: You are not currently in any active team. (Go to Student Portal -> Team to create a team.)");
  } else {
    for (const t of teams) {
      const roster = members
        .filter((m) => m.team_id === t.id && m.student?.full_name)
        .map((m) => `${m.student.full_name} (${m.member_role}${m.student_id === uid ? ", YOU" : ""})`);
      lines.push(`Team: "${t.team_name}" [${t.team_code || t.status}] — Members: ${roster.join(", ") || "none"}`);
    }
  }

  if (projects.length === 0) {
    lines.push("Projects: No project proposals created yet. (Go to Student Portal -> New proposal.)");
  } else {
    for (const p of projects) {
      const ov = overviewMap.get(p.id);
      const sup = p.supervisor?.full_name ? `${p.supervisor.full_name} (${p.supervisor.designation || "Supervisor"})` : "Not assigned yet";
      lines.push(
        `Project: "${p.project_title}" (${p.category || "General"}) | Proposal: ${p.proposal_status} (rev ${p.proposal_revision ?? 0}) | Status: ${ov?.ui_status || p.project_status} | Progress: ${ov?.progress ?? 0}% | Supervisor: ${sup} | Final Due: ${ov?.due_date || p.expected_completion_date || "Not set"}${ov?.is_delayed ? " [DELAYED]" : ""}`
      );
    }
  }

  if (milestones.length > 0) {
    lines.push(
      "Milestones: " +
        milestones
          .map((m) => `${m.milestone_title} (${m.milestone_status}, weight ${m.weight_percentage}%, due ${m.due_date || "TBD"})`)
          .join(" ; ")
    );
  }

  if (subs.length > 0) {
    lines.push(
      "Recent Submissions: " +
        subs.slice(0, 6).map((s) => `"${s.title}" [${s.submission_type}] — ${s.submission_status} (rev ${s.revision_number})`).join(" ; ")
    );
  }

  if (evals.length > 0) {
    lines.push(
      "Released Evaluations: " +
        evals.map((e) => `${e.evaluation_type}: ${e.marks_obtained}/${e.total_marks} (${e.evaluation_date || "released"})`).join(" ; ")
    );
  } else {
    lines.push("Released Evaluations: None released yet.");
  }

  if (tasks.length > 0) {
    const done = tasks.filter((t) => t.status === "completed").length;
    const overdue = tasks.filter((t) => t.status !== "completed" && t.due_date && t.due_date < today);
    const mine = tasks.filter((t) => t.assignee_id === uid && t.status !== "completed");
    lines.push(
      `Workspace Kanban Tasks: ${tasks.length} total, ${done} completed, ${tasks.length - done} pending, ${overdue.length} overdue. Assigned to you (open): ${mine.slice(0, 6).map((t) => `"${t.title}" [${t.status}, ${t.priority}, due ${t.due_date || "none"}]`).join(" ; ") || "none"}`
    );
  }

  if (meetings.length > 0) {
    lines.push(
      "Upcoming Team Meetings: " +
        meetings.slice(0, 5).map((m) => `"${m.title}" on ${String(m.scheduled_at).slice(0, 16)} (${m.status})`).join(" ; ")
    );
  }

  return lines.join("\n");
}

async function retrieveAdminContext(ctx) {
  const db = ctx.supabase;
  const uid = ctx.user.id;

  const [deptsR, sessionsR, projectsR, loadR, contactR, evalsR, usersR, notifR] = await Promise.all([
    db.from("departments").select("department_name, department_code, status").limit(30),
    db.from("academic_sessions").select("session_name, status, start_date, end_date").order("start_date", { ascending: false }).limit(10),
    db.from("projects").select("id, project_title, project_status, proposal_status, assigned_supervisor_id").order("created_at", { ascending: false }).limit(200),
    db.from("v_supervisor_load").select("supervisor_id, active_projects, supervision_capacity").limit(100),
    db.from("contact_messages").select("id, status").limit(200),
    db.from("evaluations").select("id, evaluation_type, released_to_students").eq("is_current", true).limit(200),
    db.from("profiles").select("id, role, account_status").limit(500),
    db.from("notifications").select("id").eq("recipient_id", uid).eq("is_read", false).limit(50),
  ]);

  const depts = safeList(deptsR);
  const sessions = safeList(sessionsR);
  const projects = safeList(projectsR);
  const load = safeList(loadR);
  const contacts = safeList(contactR);
  const evals = safeList(evalsR);
  const users = safeList(usersR);
  const unreadNotifs = safeList(notifR);

  const countBy = (arr, fn) => arr.reduce((acc, x) => { const k = fn(x); acc[k] = (acc[k] || 0) + 1; return acc; }, {});
  const byRole = countBy(users, (u) => u.role);
  const byProjStatus = countBy(projects, (p) => p.project_status);
  const pendingProposals = projects.filter((p) => p.proposal_status === "submitted");
  const unassignedApproved = projects.filter((p) => p.proposal_status === "approved" && !p.assigned_supervisor_id && !["completed", "cancelled", "rejected"].includes(p.project_status));
  const pendingReleaseEvals = evals.filter((e) => !e.released_to_students);
  const newContacts = contacts.filter((c) => c.status === "new");
  const totalSlots = load.reduce((s, r) => s + Number(r.supervision_capacity || 0), 0);
  const usedSlots = load.reduce((s, r) => s + Number(r.active_projects || 0), 0);

  return [
    `Date Today: ${todayStr()}`,
    `Admin User: ${ctx.profile?.full_name || "Administrator"} | Unread Notifications: ${unreadNotifs.length}`,
    `Platform Users: ${users.length} total (Students: ${byRole.user || 0}, Supervisors: ${byRole.worker || 0}, Admins: ${byRole.admin || 0})`,
    `Departments (${depts.length}): ${depts.map((d) => `${d.department_name} (${d.department_code}, ${d.status})`).join(", ") || "none"}`,
    `Academic Sessions: ${sessions.map((s) => `${s.session_name} [${s.status}]`).join(", ") || "none"}`,
    `Projects (${projects.length} total): ${Object.entries(byProjStatus).map(([k, v]) => `${k}: ${v}`).join(", ") || "none"}`,
    `Action Items -> Pending Proposals to Review: ${pendingProposals.length}${pendingProposals.length ? ` (${pendingProposals.slice(0, 5).map((p) => `"${p.project_title}"`).join(", ")})` : ""} | Approved Projects Needing Supervisor Assignment: ${unassignedApproved.length} | Unreleased Evaluations Awaiting Approval/Release: ${pendingReleaseEvals.length} | New Contact Inbox Messages: ${newContacts.length}`,
    `Supervisor Capacity: ${usedSlots} active project assignments out of ${totalSlots} total slots across ${load.length} active supervisors.`,
  ].join("\n");
}

async function retrieveSupervisorContext(ctx) {
  const db = ctx.supabase;
  const uid = ctx.user.id;

  const [projectsR, subsR, notifR] = await Promise.all([
    db.from("projects").select("id, project_title, project_status, proposal_status, expected_completion_date").eq("assigned_supervisor_id", uid).limit(30),
    db.from("submissions").select("title, submission_status, submitted_at").eq("submission_status", "submitted").order("submitted_at", { ascending: false }).limit(15),
    db.from("notifications").select("id").eq("recipient_id", uid).eq("is_read", false).limit(50),
  ]);

  const projects = safeList(projectsR);
  const pendingSubs = safeList(subsR);
  const unreadNotifs = safeList(notifR);

  return [
    `Date Today: ${todayStr()}`,
    `Supervisor: ${ctx.profile?.full_name || "Supervisor"} | Unread Notifications: ${unreadNotifs.length}`,
    `Assigned Projects (${projects.length}): ${projects.map((p) => `"${p.project_title}" [${p.project_status}, proposal: ${p.proposal_status}]`).join(" ; ") || "none"}`,
    `Pending Submissions to Review: ${pendingSubs.length}${pendingSubs.length ? ` (${pendingSubs.slice(0, 5).map((s) => `"${s.title}"`).join(", ")})` : ""}`,
  ].join("\n");
}

const RETRIEVERS = {
  user: retrieveStudentContext,
  admin: retrieveAdminContext,
  worker: retrieveSupervisorContext,
};

export async function retrieveAuthorizedContext(ctx) {
  try {
    const fn = RETRIEVERS[ctx.role];
    if (!fn) return `Date Today: ${todayStr()}\nRole: ${ctx.role}\nNo role-specific data retriever configured yet.`;
    return await fn(ctx);
  } catch {
    return `Date Today: ${todayStr()}\nLive database context could not be retrieved right now; rely only on verified platform workflows and tell the user if live records cannot be verified.`;
  }
}

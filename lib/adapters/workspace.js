import { EVALUATION_CRITERIA } from "../ui-constants.js";
import { toUser, toDocument, toProject, toTeam, toMilestone, toSubmission, toFeedback, toEvaluation, toActivity, toNotification } from "./entities.js";

const byDateDesc = (key) => (a, b) => String(b[key] || "").localeCompare(String(a[key] || ""));

/** Raw `GET /api/workspace` payload -> UI-shaped dataset + selectors with the same names/signatures as the old lib/data.js. */
export function buildWorkspace(raw = {}) {
  const departments = raw.departments || [];
  const deptById = new Map(departments.map((d) => [d.id, d]));
  const users = (raw.profiles || []).map((p) => toUser(p, deptById));
  const userById = new Map(users.map((u) => [u.id, u]));
  const documents = (raw.documents || []).map(toDocument);
  const docsByProject = new Map();
  (raw.documents || []).forEach((r, i) => { const list = docsByProject.get(r.project_id) || []; list.push(documents[i]); docsByProject.set(r.project_id, list); });
  const overviewById = new Map((raw.v_project_overview || []).map((o) => [o.project_id, o]));
  const projects = (raw.projects || []).map((p) => toProject(p, overviewById.get(p.id), docsByProject.get(p.id) || []));
  const teams = (raw.teams || []).map((t) => {
    const proj = projects.filter((p) => p.teamId === t.id).sort(byDateDesc("createdAt"))[0];
    return toTeam(t, raw.team_members || [], proj?.id || null);
  });
  const milestones = (raw.milestones || []).map(toMilestone);
  const submissions = (raw.submissions || []).map((s) => toSubmission(s, documents)).sort(byDateDesc("submittedAt"));
  const allFeedback = (raw.feedback || []).map(toFeedback);
  const supersededIds = new Set(allFeedback.map((f) => f.supersedesId).filter(Boolean));
  const feedback = allFeedback.filter((f) => !supersededIds.has(f.id)).sort(byDateDesc("createdAt"));
  const evaluations = (raw.evaluations || []).map(toEvaluation);
  const activities = (raw.v_project_activity || []).map(toActivity).sort(byDateDesc("createdAt"));
  const notifications = (raw.notifications || []).map(toNotification).sort(byDateDesc("createdAt"));
  const load = new Map((raw.v_supervisor_load || []).map((l) => [l.supervisor_id, l]));
  const assignments = (raw.supervisor_assignments || []).map((a) => ({ id: a.id, projectId: a.project_id, supervisorId: a.supervisor_id, status: a.assignment_status }));
  const currentSession = (raw.academic_sessions || []).find((s) => s.status === "current") || null;

  const pick = (list, ids) => (ids ? list.filter((x) => ids.includes(x.projectId)) : list);
  const teamsOf = (studentId) => teams.filter((t) => t.memberIds.includes(studentId));

  return {
    viewerId: raw.userId, role: raw.role, generatedAt: raw.generatedAt, truncated: raw.truncated || [],
    users, teams, projects, milestones, submissions, feedback, evaluations, activities, notifications, documents, departments, currentSession,
    getUser: (id) => userById.get(id) || null,
    getCurrentUser: () => userById.get(raw.userId) || null,
    getUsers: (role) => (role ? users.filter((u) => u.role === role) : users),
    getTeam: (id) => teams.find((t) => t.id === id) || null,
    getTeams: () => teams,
    getTeamMembers: (team) => (team ? team.memberIds.map((id) => userById.get(id)).filter(Boolean) : []),
    getTeamForStudent: (studentId) => teamsOf(studentId)[0] || null,
    getProject: (id) => projects.find((p) => p.id === id) || null,
    getProjects: () => projects,
    getProjectsForStudent: (studentId) => { const ids = teamsOf(studentId).map((t) => t.id); return projects.filter((p) => ids.includes(p.teamId)); },
    getProjectsForSupervisor: (supervisorId) => projects.filter((p) => p.supervisorId === supervisorId),
    getMilestones: (projectId) => milestones.filter((m) => m.projectId === projectId), // no id => none (never leaks other projects)
    getAllMilestones: () => milestones,
    getMilestone: (id) => milestones.find((m) => m.id === id) || null,
    getSubmissions: (ids) => pick(submissions, ids),
    getSubmissionsAll: () => submissions,
    getFeedback: (ids) => pick(feedback, ids),
    getEvaluations: (ids) => pick(evaluations, ids),
    getEvaluationCriteria: () => EVALUATION_CRITERIA,
    evaluationTotal: (e) => (e && Number.isFinite(e.total) ? e.total : Object.values(e?.scores || {}).reduce((s, v) => s + Number(v || 0), 0)),
    getActivities: (ids) => pick(activities, ids),
    getNotifications: () => notifications,
    getDepartments: () => departments,
    getSessions: () => raw.academic_sessions || [],
    getActiveAssignment: (projectId) => assignments.find((a) => a.projectId === projectId) || null,
    getSupervisorLoad: (id) => { const l = load.get(id); return { active: Number(l?.active_projects || 0), capacity: l?.supervision_capacity ?? userById.get(id)?.capacity ?? null }; },
    countBy: (items, key) => items.reduce((acc, item) => { acc[item[key]] = (acc[item[key]] || 0) + 1; return acc; }, {}),
  };
}

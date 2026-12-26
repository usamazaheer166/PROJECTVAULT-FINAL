/**
 * MARKETING-PREVIEW FIXTURES ONLY. Fictional sample data for the public landing-page demo (components/landing/DashboardPreview.jsx).
 * Authenticated dashboards MUST NOT import from lib/fixtures: they load real data via /api/workspace (see lib/adapters).
 * Enforced by tests/backend/no-mock-data.test.js and qa/unit/no-mock-data.test.js.
 */
/**
 * Data access layer for the frontend.
 *
 * INTEGRATION POINT: each function below maps to a proposed API endpoint
 * (see FRONTEND_HANDOFF.md §6). Today they read centralized mock data
 * synchronously; the backend agent can replace them with fetch calls.
 */
import {
  ACTIVITIES,
  CURRENT_USER_IDS,
  EVALUATION_CRITERIA,
  EVALUATIONS,
  FEEDBACK,
  MILESTONES,
  NOTIFICATIONS,
  PROJECTS,
  SUBMISSIONS,
  TEAMS,
  USERS,
} from "./marketing-preview-data.js";

export const getUser = (id) => USERS.find((u) => u.id === id) || null;
export const getCurrentUser = (role) => getUser(CURRENT_USER_IDS[role]);
export const getUsers = (role) => (role ? USERS.filter((u) => u.role === role) : USERS);

export const getTeam = (id) => TEAMS.find((t) => t.id === id) || null;
export const getTeams = () => TEAMS;
export const getTeamMembers = (team) => (team ? team.memberIds.map(getUser).filter(Boolean) : []);
export const getTeamForStudent = (studentId) =>
  TEAMS.find((t) => t.memberIds.includes(studentId)) || null;

export const getProject = (id) => PROJECTS.find((p) => p.id === id) || null;
export const getProjects = () => PROJECTS;
export const getProjectsForStudent = (studentId) => {
  const teamIds = TEAMS.filter((t) => t.memberIds.includes(studentId)).map((t) => t.id);
  return PROJECTS.filter((p) => teamIds.includes(p.teamId));
};
export const getProjectsForSupervisor = (supervisorId) =>
  PROJECTS.filter((p) => p.supervisorId === supervisorId);

export const getMilestones = (projectId) =>
  projectId ? MILESTONES.filter((m) => m.projectId === projectId) : MILESTONES;
export const getMilestone = (id) => MILESTONES.find((m) => m.id === id) || null;

export const getSubmissions = (projectIds) =>
  (projectIds ? SUBMISSIONS.filter((s) => projectIds.includes(s.projectId)) : SUBMISSIONS)
    .slice()
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));

export const getFeedback = (projectIds) =>
  (projectIds ? FEEDBACK.filter((f) => projectIds.includes(f.projectId)) : FEEDBACK)
    .slice()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

export const getEvaluations = (projectIds) =>
  projectIds ? EVALUATIONS.filter((e) => projectIds.includes(e.projectId)) : EVALUATIONS;
export const getEvaluationCriteria = () => EVALUATION_CRITERIA;
export const evaluationTotal = (evaluation) =>
  Object.values(evaluation?.scores || {}).reduce((sum, v) => sum + Number(v || 0), 0);

export const getActivities = (projectIds) =>
  (projectIds ? ACTIVITIES.filter((a) => projectIds.includes(a.projectId)) : ACTIVITIES)
    .slice()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

export const getNotifications = (role) => NOTIFICATIONS[role] || [];

export function countBy(items, key) {
  return items.reduce((acc, item) => {
    acc[item[key]] = (acc[item[key]] || 0) + 1;
    return acc;
  }, {});
}

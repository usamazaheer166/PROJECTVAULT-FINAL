import { describe, it, expect } from "vitest";
import { USERS, TEAMS, PROJECTS, MILESTONES, SUBMISSIONS, FEEDBACK, EVALUATIONS, ACTIVITIES, PROJECT_STATUSES, EVALUATION_CRITERIA } from "@/lib/fixtures/marketing-preview-data";

const ids = (a) => a.map((x) => x.id);
const unique = (a) => new Set(a).size === a.length;
const userIds = new Set(ids(USERS));
const projectIds = new Set(ids(PROJECTS));
const milestoneIds = new Set(ids(MILESTONES));
const submissionIds = new Set(ids(SUBMISSIONS));

describe("mock data referential integrity", () => {
  it.each([["USERS", USERS], ["TEAMS", TEAMS], ["PROJECTS", PROJECTS], ["MILESTONES", MILESTONES], ["SUBMISSIONS", SUBMISSIONS], ["FEEDBACK", FEEDBACK]])("%s ids are unique", (_n, list) => expect(unique(ids(list))).toBe(true));
  it("user emails are unique (case-insensitive)", () => expect(unique(USERS.map((u) => u.email.toLowerCase()))).toBe(true));
  it("student registration numbers are unique", () => expect(unique(USERS.filter((u) => u.regNo).map((u) => u.regNo))).toBe(true));
  it("every team leader and member exists and the leader is a member", () => {
    for (const t of TEAMS) {
      expect(userIds.has(t.leaderId)).toBe(true);
      expect(t.memberIds.every((m) => userIds.has(m))).toBe(true);
      expect(t.memberIds).toContain(t.leaderId);
      expect(t.memberIds.length).toBeLessThanOrEqual(4);
    }
  });
  it("a student belongs to at most one team", () => {
    const all = TEAMS.flatMap((t) => t.memberIds);
    expect(unique(all)).toBe(true);
  });
  it("projects reference existing teams/supervisors and valid statuses", () => {
    const teamIds = new Set(ids(TEAMS));
    for (const p of PROJECTS) {
      expect(teamIds.has(p.teamId)).toBe(true);
      if (p.supervisorId) expect(USERS.find((u) => u.id === p.supervisorId)?.role).toBe("supervisor");
      expect(PROJECT_STATUSES).toContain(p.status);
      expect(p.progress).toBeGreaterThanOrEqual(0);
      expect(p.progress).toBeLessThanOrEqual(100);
    }
  });
  it("milestones, submissions, feedback, evaluations, activities reference real projects", () => {
    for (const list of [MILESTONES, SUBMISSIONS, FEEDBACK, EVALUATIONS, ACTIVITIES]) for (const x of list) expect(projectIds.has(x.projectId)).toBe(true);
  });
  it("submissions reference existing milestones and users", () => {
    for (const s of SUBMISSIONS) {
      expect(milestoneIds.has(s.milestoneId)).toBe(true);
      expect(userIds.has(s.submittedBy)).toBe(true);
    }
  });
  it("feedback submission links resolve", () => {
    for (const f of FEEDBACK) if (f.submissionId) expect(submissionIds.has(f.submissionId)).toBe(true);
  });
  it("milestone weights sum to 100 per project", () => {
    for (const pid of projectIds) {
      const ms = MILESTONES.filter((m) => m.projectId === pid);
      if (ms.length) expect(ms.reduce((s, m) => s + m.weight, 0)).toBe(100);
    }
  });
  it("evaluation scores never exceed rubric maxima", () => {
    for (const e of EVALUATIONS) for (const c of EVALUATION_CRITERIA) expect(Number(e.scores[c.key])).toBeLessThanOrEqual(c.max);
  });
  it("all dates parse", () => {
    for (const x of [...SUBMISSIONS.map((s) => s.submittedAt), ...PROJECTS.map((p) => p.createdAt), ...USERS.map((u) => u.joinedAt)]) expect(Number.isNaN(new Date(x).getTime())).toBe(false);
  });
});

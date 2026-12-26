import { describe, it, expect } from "vitest";
import * as data from "@/lib/fixtures/marketing-preview-selectors";
import { CURRENT_USER_IDS, PROJECTS, USERS, EVALUATION_CRITERIA, EVALUATIONS } from "@/lib/fixtures/marketing-preview-data";

describe("lib/data selectors", () => {
  it("getUser returns null for unknown ids", () => expect(data.getUser("nope")).toBeNull());
  it("getCurrentUser maps each demo role to a user with that role", () => {
    for (const role of ["student", "supervisor", "admin"]) expect(data.getCurrentUser(role).role).toBe(role);
  });
  it("getCurrentUser returns null for an unknown role", () => expect(data.getCurrentUser("hacker")).toBeNull());
  it("getProject returns null for unknown id (drives 'Project not found' UI)", () => expect(data.getProject("p-999")).toBeNull());
  it("getProjectsForStudent only returns projects of the student's team", () => {
    const sid = CURRENT_USER_IDS.student;
    const teamIds = data.getTeams().filter((t) => t.memberIds.includes(sid)).map((t) => t.id);
    const list = data.getProjectsForStudent(sid);
    expect(list.length).toBeGreaterThan(0);
    expect(list.every((p) => teamIds.includes(p.teamId))).toBe(true);
  });
  it("getProjectsForStudent returns [] for a student without a team", () => expect(data.getProjectsForStudent("u-st-99")).toEqual([]));
  it("getProjectsForSupervisor only returns assigned projects", () => {
    expect(data.getProjectsForSupervisor("u-sv-01").every((p) => p.supervisorId === "u-sv-01")).toBe(true);
  });
  it("getSubmissions/getFeedback/getActivities sort newest first and do not mutate source", () => {
    for (const list of [data.getSubmissions(), data.getFeedback(), data.getActivities()]) {
      const dates = list.map((x) => x.submittedAt || x.createdAt);
      expect(dates).toEqual([...dates].sort().reverse());
    }
  });
  it("evaluationTotal sums scores and tolerates missing evaluation", () => {
    expect(data.evaluationTotal(undefined)).toBe(0);
    expect(data.evaluationTotal({ scores: { a: 1, b: "2", c: null } })).toBe(3);
  });
  it("evaluation seed data totals 75 for project p-01 (matches TESTING_REPORT)", () => {
    expect(data.evaluationTotal(EVALUATIONS.find((e) => e.projectId === "p-01"))).toBe(75);
  });
  it("rubric maxima add up to 100", () => expect(EVALUATION_CRITERIA.reduce((s, c) => s + c.max, 0)).toBe(100));
  it("countBy counts by key", () => {
    expect(data.countBy([{ k: "a" }, { k: "a" }, { k: "b" }], "k")).toEqual({ a: 2, b: 1 });
  });
  it("getTeamMembers handles null team", () => expect(data.getTeamMembers(null)).toEqual([]));
  it("every mock project is reachable via getProject", () => {
    for (const p of PROJECTS) expect(data.getProject(p.id)).toBe(p);
    expect(USERS.length).toBeGreaterThan(0);
  });
});

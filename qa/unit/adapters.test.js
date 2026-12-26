import { describe, it, expect } from "vitest";
import { buildWorkspace, toProject, toSubmission, toDocument, toEvaluation, toTeam, toMilestone, activitySeries, progressSeries, formatBytes } from "@/lib/adapters";
import { formatDate } from "@/lib/utils";
import { rawWorkspace as raw } from "../helpers/workspace-fixture";

describe("buildWorkspace: DB rows -> UI shapes", () => {
  const ws = buildWorkspace(raw());
  it("users: roles, statuses, department names and supervisor fields", () => {
    expect(ws.getCurrentUser()).toMatchObject({ id: "u-student", role: "student", status: "active", department: "Computer Science", regNo: "CS-101" });
    expect(ws.getUser("u-mate").status).toBe("suspended");
    expect(ws.getUser("u-sup")).toMatchObject({ role: "supervisor", designation: "Professor", expertise: ["AI", "IoT"], capacity: 4 });
    expect(ws.getUsers("supervisor")).toHaveLength(1);
  });
  it("teams: only ACTIVE members, leader from member_role, project link = newest project of the team", () => {
    const t = ws.getTeam("t1");
    expect(t.memberIds).toEqual(["u-student", "u-mate"]);
    expect(t.leaderId).toBe("u-student");
    expect(t.projectId).toBe("p1");
    expect(ws.getTeamForStudent("u-mate").id).toBe("t1");
    expect(ws.getTeamForStudent("nobody")).toBeNull();
  });
  it("projects: view values (status, clamped progress, delayed, due) and proposal documents only", () => {
    const p = ws.getProject("p1");
    expect(p).toMatchObject({ status: "in_progress", progress: 42.5, delayed: true, dueDate: "2027-05-30", milestonesTotal: 4, milestonesCompleted: 2, supervisorId: "u-sup" });
    expect(p.documents.map((d) => d.id)).toEqual(["dc2"]);
    expect(ws.getProject("p0").status).toBe("changes_requested");
    expect(ws.getProjectsForStudent("u-student").map((x) => x.id).sort()).toEqual(["p0", "p1"]);
    expect(ws.getProjectsForSupervisor("u-sup").map((x) => x.id)).toEqual(["p1"]);
  });
  it("milestones: statuses mapped, weights numeric; getMilestones(undefined) returns NOTHING (no cross-project leak)", () => {
    expect(ws.getMilestones("p1").map((m) => m.status)).toEqual(["completed", "submitted", "pending"]);
    expect(ws.getMilestones("p1")[0]).toMatchObject({ weight: 25, completedAt: "2026-10-12" });
    expect(ws.getMilestones(undefined)).toEqual([]);
    expect(ws.getAllMilestones()).toHaveLength(3);
  });
  it("submissions: approved -> accepted, files attached from documents, newest first", () => {
    const [first, second] = ws.getSubmissions(["p1"]);
    expect(first.id).toBe("sb2");
    expect(first).toMatchObject({ status: "under_review", fileName: "—" });
    expect(second).toMatchObject({ status: "accepted", dbStatus: "approved", version: 2, fileName: "proposal.pdf", fileSize: "2.5 MB" });
    expect(second.files[0].id).toBe("dc1");
  });
  it("feedback types mapped; evaluations expose recorded/released and rubric scores", () => {
    expect(ws.getFeedback(["p1"]).map((f) => f.type).sort()).toEqual(["approval", "comment", "revision"]);
    const [e1, e2] = ws.getEvaluations(["p1"]);
    expect(e1).toMatchObject({ status: "recorded", released: false, total: 75, outOf: 100 });
    expect(e1.scores.implementation).toBe(22);
    expect(e2).toMatchObject({ status: "released", scores: null });
    expect(ws.evaluationTotal(e1)).toBe(75);
  });
  it("notifications, activity, supervisor load, assignments and session", () => {
    expect(ws.getNotifications()[0]).toMatchObject({ title: "Reviewed", body: "Your submission was approved", read: false });
    expect(ws.getActivities(["p1"])[0].message).toContain("Proposal doc");
    expect(ws.getSupervisorLoad("u-sup")).toEqual({ active: 3, capacity: 4 });
    expect(ws.getSupervisorLoad("ghost")).toEqual({ active: 0, capacity: null });
    expect(ws.getActiveAssignment("p1").id).toBe("as1");
    expect(ws.currentSession.session_name).toBe("FYP 2026-27");
  });
  it("an empty payload builds without throwing (new account, no data)", () => {
    const empty = buildWorkspace({ userId: "x", role: "user" });
    expect(empty.getCurrentUser()).toBeNull();
    expect(empty.getProjectsForStudent("x")).toEqual([]);
    expect(empty.getTeamMembers(null)).toEqual([]);
  });
});

describe("entity adapters are defensive", () => {
  it("toProject clamps/handles junk progress and missing overview", () => {
    expect(toProject({ id: "p", project_title: "T", project_status: "draft", proposal_status: "draft" }, { progress: 250 }).progress).toBe(100);
    expect(toProject({ id: "p", project_title: "T" }, { progress: "abc" }).progress).toBe(0);
    expect(toProject({ id: "p", project_title: "T" }, null).status).toBe("draft");
  });
  it("formatBytes", () => {
    expect(formatBytes(512)).toBe("512 B"); expect(formatBytes(1536)).toBe("1.5 KB"); expect(formatBytes(5 * 1024 * 1024)).toBe("5.0 MB");
    expect(formatBytes("x")).toBe("—"); expect(formatBytes(-1)).toBe("—");
  });
  it("toEvaluation tolerates missing criteria_scores; toSubmission tolerates no files", () => {
    expect(toEvaluation({ id: "e", marks_obtained: 10, total_marks: 20, released_to_students: false }).scores).toBeNull();
    expect(toSubmission({ id: "s", submission_status: "x", title: "t" }, []).files).toEqual([]);
    expect(toTeam({ id: "t", team_name: "n", created_by: "c" }, []).leaderId).toBe("c");
    expect(toMilestone({ id: "m", milestone_title: "x" }).weight).toBe(0);
    expect(toDocument({ id: "d", file_name: "a.pdf", file_size: 10 }).size).toBe("10 B");
  });
});

describe("derived chart series (from real rows, no stored series)", () => {
  const now = new Date("2026-12-15T00:00:00Z");
  it("activitySeries counts submissions and reviews per UTC month and never throws on empty", () => {
    const s = activitySeries([{ submittedAt: "2026-12-01T00:00:00Z", reviewedAt: "2026-12-10T00:00:00Z" }, { submittedAt: "2026-11-20T00:00:00Z" }, { submittedAt: "bad" }], now, 3);
    expect(s.labels).toEqual(["Oct", "Nov", "Dec"]);
    expect(s.submissions).toEqual([0, 1, 1]);
    expect(s.reviews).toEqual([0, 0, 1]);
    expect(activitySeries([], now).submissions.every((n) => n === 0)).toBe(true);
  });
  it("progressSeries: cumulative planned vs actual weights, reaching 100 planned at the last due month", () => {
    const ms = [
      { weight: 25, dueDate: "2026-10-15", status: "completed", completedAt: "2026-10-12" },
      { weight: 25, dueDate: "2026-11-30", status: "submitted" },
      { weight: 50, dueDate: "2027-02-28", status: "pending" },
    ];
    const s = progressSeries(ms, now, 6);
    expect(s.planned.at(-1)).toBe(100);
    expect(s.actual.at(-1)).toBe(25);
    expect(s.planned).toEqual([...s.planned].sort((a, b) => a - b));
    expect(s.labels).toHaveLength(6);
    expect(progressSeries([], now).planned.every((n) => n === 0)).toBe(true);
  });
  it("progressSeries falls back to equal weights when no weights are set", () => {
    const s = progressSeries([{ weight: 0, dueDate: "2026-11-01", status: "completed", completedAt: "2026-11-01" }, { weight: 0, dueDate: "2026-12-01", status: "pending" }], now, 4);
    expect(s.actual.at(-1)).toBe(50);
  });
});

describe("BUG-012 formatDate never throws", () => {
  it.each([["not-a-date"], ["2026-13-45"], [{}], [NaN], ["   "]])("returns a dash for %j", (v) => { expect(() => formatDate(v)).not.toThrow(); expect(formatDate(v)).toBe("—"); });
  it("still formats valid dates (UTC) and accepts Date objects", () => {
    expect(formatDate("2026-12-20")).toContain("2026");
    expect(formatDate(new Date("2026-12-20T00:00:00Z"))).toContain("2026");
    expect(formatDate(null)).toBe("—");
  });
});

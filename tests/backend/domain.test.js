import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { createFakeDb, makeCtx, ids, okRows, dbErr, hasFilter } from "./helpers/fake-supabase.js";
import * as projects from "../../lib/services/projects.service.js";
import * as teams from "../../lib/services/teams.service.js";
import * as milestones from "../../lib/services/milestones.service.js";
import * as submissions from "../../lib/services/submissions.service.js";
import * as feedback from "../../lib/services/feedback.service.js";
import * as evaluations from "../../lib/services/evaluations.service.js";
import * as notifications from "../../lib/services/notifications.service.js";
import * as assignments from "../../lib/services/assignments.service.js";
import * as users from "../../lib/services/users.service.js";
import { parsePagination } from "../../lib/server/pagination.js";
import { projectFilters, PROJECT_PAGING } from "../../lib/validations/projects.validation.js";

const proj = (o = {}) => ({ id: ids.project, proposal_status: "submitted", proposal_revision: 1, assigned_supervisor_id: ids.worker, project_status: "pending_review", abstract: "a", description: "d", ...o });
const rejects = (p, status, code) => assert.rejects(p, (e) => { assert.equal(e.status, status); if (code) assert.equal(e.code, code); return true; });

describe("projects", () => {
  test("list applies RLS-agnostic filters + search + stable paging", async () => {
    const db = createFakeDb(() => okRows([], 0));
    const sp = new URLSearchParams(`status=approved,in_progress&departmentId=${ids.other}&supervisorId=${ids.worker}&search=ai,(x)&sortBy=project_title&sortDir=asc&page=2&pageSize=5`);
    await projects.listProjects(makeCtx("user", db), projectFilters(sp), parsePagination(sp, PROJECT_PAGING));
    const c = db.calls[0];
    assert.ok(hasFilter(c, "in", "project_status", ["approved", "in_progress"]));
    assert.ok(hasFilter(c, "eq", "department_id", ids.other));
    assert.ok(hasFilter(c, "eq", "assigned_supervisor_id", ids.worker));
    assert.deepEqual(c.range, [5, 9]);
    const orFilter = c.filters.find((f) => f[0] === "or")[1];
    assert.doesNotMatch(orFilter, /[(),]x|\(x\)/);
  });
  test("invalid filter values are rejected before any query", () => {
    assert.throws(() => projectFilters(new URLSearchParams("status=hacked")), (e) => e.status === 422);
    assert.throws(() => projectFilters(new URLSearchParams("departmentId=1")), (e) => e.status === 422);
    assert.throws(() => projectFilters(new URLSearchParams("scope=everything")), (e) => e.status === 422);
  });
  test("create derives department/session from team and stamps created_by from the session", async () => {
    const db = createFakeDb((c) => {
      if (c.table === "teams") return okRows([{ id: ids.team, department_id: "d1", academic_session_id: "s1" }]);
      if (c.action === "insert") return okRows([{ id: ids.project }]);
      return okRows([proj({ proposal_status: "draft" })]);
    });
    await projects.createProject(makeCtx("user", db), { title: "A long project title", teamId: ids.team });
    const ins = db.calls.find((c) => c.action === "insert");
    assert.equal(ins.values.created_by, ids.user);
    assert.equal(ins.values.department_id, "d1");
    assert.equal(ins.values.academic_session_id, "s1");
    assert.equal("proposal_status" in ins.values, false);
  });
  test("create against a team the caller cannot see → 404", async () => {
    const db = createFakeDb(() => okRows([]));
    await rejects(projects.createProject(makeCtx("user", db), { title: "A long project title", teamId: ids.team }), 404);
  });
  test("submit: only draft/revision_requested; requires abstract+description", async () => {
    let row = proj({ proposal_status: "approved" });
    const db = createFakeDb((c) => (c.action === "update" ? okRows([{ id: ids.project }]) : okRows([row])));
    await rejects(projects.submitProject(makeCtx("user", db), ids.project), 409, "INVALID_STATE");
    row = proj({ proposal_status: "draft", abstract: null });
    await rejects(projects.submitProject(makeCtx("user", db), ids.project), 409);
    row = proj({ proposal_status: "draft" });
    await projects.submitProject(makeCtx("user", db), ids.project);
    assert.equal(db.calls.find((c) => c.action === "update").values.proposal_status, "submitted");
  });
  test("review: unassigned supervisor is refused", async () => {
    const db = createFakeDb(() => okRows([proj({ assigned_supervisor_id: ids.other })]));
    await rejects(projects.reviewProject(makeCtx("worker", db), ids.project, "approve"), 403);
  });
  test("review: reject / revision need a comment (422)", async () => {
    const db = createFakeDb(() => okRows([proj()]));
    await rejects(projects.reviewProject(makeCtx("worker", db), ids.project, "reject", "  "), 422);
    await rejects(projects.reviewProject(makeCtx("worker", db), ids.project, "request_revision"), 422);
  });
  test("review: invalid state (already approved) → 409", async () => {
    const db = createFakeDb(() => okRows([proj({ proposal_status: "approved" })]));
    await rejects(projects.reviewProject(makeCtx("admin", db), ids.project, "approve"), 409, "INVALID_STATE");
  });
  test("review: ONE atomic review_proposal RPC call (no separate insert/update); DB errors surface", async () => {
    const db = createFakeDb((c) => (c.table === "rpc:review_proposal" ? okRows([{ id: ids.project }]) : okRows([proj()])));
    await projects.reviewProject(makeCtx("worker", db), ids.project, "approve", "Looks good");
    const rpc = db.calls.filter((c) => c.table === "rpc:review_proposal");
    assert.equal(rpc.length, 1);
    assert.deepEqual(rpc[0].values, { p_project_id: ids.project, p_decision: "approved", p_comments: "Looks good" });
    assert.equal(db.calls.filter((c) => c.table === "proposal_reviews").length, 0, "no direct proposal_reviews write");
    assert.equal(db.calls.filter((c) => c.table === "projects" && c.action === "update").length, 0, "no direct status update");
    const failing = createFakeDb((c) => (c.table === "rpc:review_proposal" ? dbErr("42501", "only an admin or the assigned supervisor can review this proposal") : okRows([proj()])));
    await rejects(projects.reviewProject(makeCtx("worker", failing), ids.project, "approve", "ok"), 403);
  });
  test("delete of invisible/forbidden project → 404", async () => {
    const db = createFakeDb(() => okRows([]));
    await rejects(projects.deleteProject(makeCtx("user", db), ids.project), 404);
  });
  test("db trigger rule violation surfaces as 409", async () => {
    const db = createFakeDb((c) => (c.action === "update" ? dbErr("23514", "projects: invalid project status transition") : okRows([proj()])));
    await rejects(projects.setProjectStatus(makeCtx("admin", db), ids.project, "completed"), 409, "INVALID_STATE");
  });
});

describe("teams", () => {
  const leaderRow = { id: "m1", member_role: "leader", status: "active" };
  test("create: one atomic create_team RPC (no client-supplied department/session; no partial state)", async () => {
    const db = createFakeDb((c) => (c.table === "rpc:create_team" ? okRows([{ id: ids.team }]) : okRows([{ id: ids.team, members: [] }])));
    await teams.createTeam(makeCtx("user", db), { teamName: "Team Rocket", academicSessionId: ids.other });
    const rpc = db.calls.filter((c) => c.table === "rpc:create_team");
    assert.equal(rpc.length, 1);
    assert.deepEqual(rpc[0].values, { p_team_name: "Team Rocket" });
    assert.equal(db.calls.filter((c) => c.table === "teams" && c.action === "insert").length, 0);
    assert.equal(db.calls.filter((c) => c.table === "team_members" && c.action === "insert").length, 0);
  });
  test("create: RPC failure maps to an API error and nothing else is written", async () => {
    const db = createFakeDb((c) => (c.table === "rpc:create_team" ? dbErr("23514", "there is no current academic session") : okRows([])));
    await rejects(teams.createTeam(makeCtx("user", db), { teamName: "Team Rocket" }), 409);
  });
  test("add member by e-mail uses find_student_by_email; not-eligible gives one generic 404 (no enumeration)", async () => {
    let found = [{ id: ids.user2 }];
    const db = createFakeDb((c) => {
      if (c.table === "teams") return okRows([{ id: ids.team }]);
      if (c.table === "rpc:find_student_by_email") return okRows(found);
      return okRows([]);
    });
    await teams.addMember(makeCtx("user", db), ids.team, { email: "mate@uni.edu.pk" });
    assert.deepEqual(db.calls.find((c) => c.table === "rpc:find_student_by_email").values, { p_email: "mate@uni.edu.pk" });
    found = [];
    const e1 = await teams.addMember(makeCtx("user", db), ids.team, { email: "ghost@uni.edu.pk" }).catch((e) => e);
    const e2 = await teams.addMember(makeCtx("user", db), ids.team, { registrationNumber: "nope" }).catch((e) => e);
    assert.equal(e1.status, 404); assert.equal(e1.code, "STUDENT_NOT_ELIGIBLE");
    assert.equal(e1.message, e2.message, "email and registration lookups must be indistinguishable");
  });
  test("add member: duplicate active → 409; unknown registration → 404", async () => {
    let found = [{ id: ids.user2 }];
    let prior = { id: "m2", status: "active" };
    const db = createFakeDb((c) => {
      if (c.table === "teams") return okRows([{ id: ids.team }]);
      if (c.table === "rpc:find_student_by_registration") return okRows(found);
      if (c.table === "team_members" && c.action === "select") return okRows(prior ? [prior] : []);
      return okRows([]);
    });
    const ctx = makeCtx("user", db);
    await rejects(teams.addMember(ctx, ids.team, { registrationNumber: "2021-CS-1" }), 409, "ALREADY_MEMBER");
    found = []; await rejects(teams.addMember(ctx, ids.team, { registrationNumber: "nope" }), 404);
  });
  test("team size is only limited when TEAM_MAX_MEMBERS is configured", async () => {
    const mk = () => createFakeDb((c) => {
      if (c.table === "teams") return okRows([{ id: ids.team }]);
      if (c.table === "rpc:find_student_by_registration") return okRows([{ id: ids.user2 }]);
      if (c.table === "team_members" && c.action === "select" && c.filters.some((f) => f[1] === "student_id")) return okRows([]);
      if (c.table === "team_members" && c.action === "select") return okRows([{}, {}, {}, {}]);
      return okRows([]);
    });
    delete process.env.TEAM_MAX_MEMBERS;
    assert.equal(teams.teamMaxMembers(), null);
    await teams.addMember(makeCtx("user", mk()), ids.team, { registrationNumber: "x" }); // no cap → allowed
    process.env.TEAM_MAX_MEMBERS = "4";
    await rejects(teams.addMember(makeCtx("user", mk()), ids.team, { registrationNumber: "x" }), 409, "TEAM_FULL");
    delete process.env.TEAM_MAX_MEMBERS;
  });
  test("remove: leader cannot be removed; self-removal is `left`; leader removal of others is `removed`", async () => {
    let row = leaderRow;
    const db = createFakeDb((c) => (c.action === "update" ? okRows([{ id: "m1" }]) : okRows([row])));
    await rejects(teams.removeMember(makeCtx("user", db), ids.team, ids.user2), 409, "LEADER_REMOVAL");
    row = { id: "m3", member_role: "member", status: "active" };
    await teams.removeMember(makeCtx("user", db, ids.user2), ids.team, ids.user2);
    assert.equal(db.calls.find((c) => c.action === "update").values.status, "left");
    await teams.removeMember(makeCtx("user", db), ids.team, ids.user2);
    assert.equal(db.calls.filter((c) => c.action === "update")[1].values.status, "removed");
  });
});

describe("assignments", () => {
  test("assign goes through the atomic RPC", async () => {
    const db = createFakeDb((c) => (c.action === "rpc" ? okRows({ id: "a1" }) : okRows([{ id: "a1", assignment_status: "active" }])));
    await assignments.assign(makeCtx("admin", db), ids.project, ids.worker);
    const rpc = db.calls.find((c) => c.action === "rpc");
    assert.equal(rpc.table, "rpc:assign_supervisor");
    assert.deepEqual(rpc.values, { p_project_id: ids.project, p_supervisor_id: ids.worker });
  });
  test("RPC rejection (non-worker supervisor) maps to a safe error", async () => {
    const db = createFakeDb(() => dbErr("23514", "supervisor must be an active worker"));
    await rejects(assignments.assign(makeCtx("admin", db), ids.project, ids.user), 409);
  });
  test("only active assignments can be closed", async () => {
    const db = createFakeDb(() => okRows([{ id: "a1", assignment_status: "revoked" }]));
    await rejects(assignments.closeAssignment(makeCtx("admin", db), "a1", "revoked"), 409);
  });
});

describe("users", () => {
  test("self-update only touches whitelisted columns and the caller's own row", async () => {
    const db = createFakeDb(() => okRows([{ id: ids.user }]));
    await users.updateMe(makeCtx("user", db), { full_name: "New Name" });
    const c = db.calls[0];
    assert.deepEqual(Object.keys(c.values), ["full_name"]);
    assert.ok(hasFilter(c, "eq", "id", ids.user));
  });
  test("admin cannot change own role/status; role change uses RPC", async () => {
    const db = createFakeDb((c) => {
      if (c.action === "rpc") return okRows(null);
      const self = c.filters.some((f) => f[2] === ids.admin);
      return okRows([{ id: self ? ids.admin : ids.worker, role: self ? "admin" : "user", account_status: "active", department_id: null, registration_number: null }]);
    });
    await rejects(users.adminUpdateUser(makeCtx("admin", db), ids.admin, { role: "user" }), 400);
    await rejects(users.adminUpdateUser(makeCtx("admin", db), ids.admin, { accountStatus: "suspended" }), 400);
    await users.adminUpdateUser(makeCtx("admin", db), ids.worker, { role: "worker" });
    assert.equal(db.calls.find((c) => c.action === "rpc").table, "rpc:admin_set_user_role");
    await rejects(users.adminUpdateUser(makeCtx("user", db), ids.worker, { role: "admin" }), 403);
  });
});

describe("milestones & submissions", () => {
  test("invalid milestone transition rejected before the DB; overdue cannot be set", async () => {
    const db = createFakeDb(() => okRows([{ id: ids.milestone, milestone_status: "completed" }]));
    await rejects(milestones.updateMilestone(makeCtx("worker", db), ids.milestone, { status: "in_progress" }), 409, "INVALID_STATE");
    assert.equal(db.calls.some((c) => c.action === "update"), false);
  });
  test("valid milestone transition is applied", async () => {
    const db = createFakeDb((c) => okRows([{ id: ids.milestone, milestone_status: "submitted" }]));
    await milestones.updateMilestone(makeCtx("worker", db), ids.milestone, { status: "approved" });
    assert.equal(db.calls.find((c) => c.action === "update").values.milestone_status, "approved");
  });
  test("milestone numbering continues the sequence", async () => {
    const db = createFakeDb((c) => (c.action === "insert" ? okRows([{ id: ids.milestone }]) : okRows([{ milestone_number: 3 }])));
    await milestones.createMilestone(makeCtx("worker", db), ids.project, { title: "Design", dueDate: "2026-12-01" });
    assert.equal(db.calls.find((c) => c.action === "insert").values.milestone_number, 4);
  });
  test("student milestone submit creates a `milestone` submission for that milestone's project", async () => {
    const db = createFakeDb((c) => {
      if (c.table === "milestones") return okRows([{ id: ids.milestone, project_id: ids.project }]);
      if (c.table === "submissions" && c.action === "insert") return okRows([{ id: ids.submission }]);
      return okRows([{ id: ids.submission }]);
    });
    await milestones.submitMilestone(makeCtx("user", db), ids.milestone, { title: "Report v1" });
    const ins = db.calls.find((c) => c.action === "insert");
    assert.equal(ins.values.submission_type, "milestone");
    assert.equal(ins.values.project_id, ids.project);
    assert.equal(ins.values.submitted_by, ids.user);
  });
  test("only students create submissions", async () => {
    const db = createFakeDb(() => okRows([]));
    await rejects(submissions.createSubmission(makeCtx("worker", db), { projectId: ids.project, submissionType: "other", title: "t" }), 403);
  });
  test("students cannot review submissions", async () => {
    const db = createFakeDb(() => okRows([]));
    await rejects(submissions.reviewSubmission(makeCtx("user", db), ids.submission, { decision: "approved" }), 403);
  });
  test("reviewer cannot review a submission they submitted", async () => {
    const db = createFakeDb(() => okRows([{ id: ids.submission, submission_status: "submitted", submitted_by: ids.worker }]));
    await rejects(submissions.reviewSubmission(makeCtx("worker", db), ids.submission, { decision: "approved" }), 403);
  });
  test("invalid submission transition (approved → rejected) → 409", async () => {
    const db = createFakeDb(() => okRows([{ id: ids.submission, submission_status: "approved", submitted_by: ids.user }]));
    await rejects(submissions.reviewSubmission(makeCtx("worker", db), ids.submission, { decision: "rejected" }), 409, "INVALID_STATE");
  });
  test("review: ONE atomic review_submission RPC (status + milestone + feedback); rules enforced before it", async () => {
    const sub = { id: ids.submission, project_id: ids.project, milestone_id: ids.milestone, submission_status: "submitted", submitted_by: ids.user, submission_type: "milestone" };
    const db = createFakeDb((c) => {
      if (c.table === "rpc:review_submission") return okRows([{ id: ids.submission }]);
      if (c.table === "documents") return okRows([]);
      return okRows([sub]);
    });
    const r = await submissions.reviewSubmission(makeCtx("worker", db), ids.submission, { decision: "approved", feedback: "Great work overall" });
    assert.equal(r.warnings.length, 0);
    const rpc = db.calls.filter((c) => c.table === "rpc:review_submission");
    assert.equal(rpc.length, 1);
    assert.deepEqual(rpc[0].values, { p_submission_id: ids.submission, p_decision: "approved", p_feedback: "Great work overall" });
    for (const t of ["milestones", "feedback"]) assert.equal(db.calls.filter((c) => c.table === t && c.action !== "select").length, 0, `no direct ${t} write`);
    await rejects(submissions.reviewSubmission(makeCtx("worker", db), ids.submission, { decision: "revision_requested" }), 422);
    await rejects(submissions.reviewSubmission(makeCtx("user", db), ids.submission, { decision: "approved" }), 403);
  });
});

describe("feedback", () => {
  test("only supervisors create feedback; supervisor_id comes from session", async () => {
    const db = createFakeDb(() => okRows([{ id: "f1" }]));
    await rejects(feedback.createFeedback(makeCtx("user", db), { projectId: ids.project, feedbackText: "x", feedbackType: "general" }), 403);
    await feedback.createFeedback(makeCtx("worker", db), { projectId: ids.project, feedbackText: "Good progress so far", feedbackType: "general" });
    assert.equal(db.calls[0].values.supervisor_id, ids.worker);
  });
  test("correction supersedes the original and is limited to the author", async () => {
    const orig = { id: "f1", supervisor_id: ids.worker, project_id: ids.project, feedback_text: "old text here", feedback_type: "general", milestone_id: null, submission_id: null, student_id: null };
    const db = createFakeDb((c) => okRows([orig]));
    await rejects(feedback.correctFeedback(makeCtx("worker", db, ids.other), "f1", { feedbackText: "new text here ok" }), 403);
    await feedback.correctFeedback(makeCtx("worker", db), "f1", { feedbackText: "new text here ok" });
    assert.equal(db.calls.find((c) => c.action === "insert").values.supersedes_id, "f1");
  });
  test("list flags superseded rows with one extra query (no N+1)", async () => {
    const db = createFakeDb((c) => {
      if (c.cols === "supersedes_id") return okRows([{ supersedes_id: "f1" }]);
      return okRows([{ id: "f1" }, { id: "f2" }], 2);
    });
    const r = await feedback.listFeedback(makeCtx("user", db), {}, { sortBy: "created_at", ascending: false, from: 0, to: 19 });
    assert.deepEqual(r.rows.map((x) => x.is_superseded), [true, false]);
    assert.equal(db.calls.length, 2);
  });
});

describe("evaluations", () => {
  test("rubric total is computed server-side from the frontend rubric (max 100)", () => {
    const m = evaluations.resolveMarks({ scores: { problem: 15, design: 20, implementation: 30, testing: 15, documentation: 10, presentation: 10 } });
    assert.deepEqual(m, { marks_obtained: 100, total_marks: 100, criteria_scores: { problem: 15, design: 20, implementation: 30, testing: 15, documentation: 10, presentation: 10 } });
    assert.equal(evaluations.resolveMarks({ scores: { problem: 10, design: 10, implementation: 10, testing: 10, documentation: 5, presentation: 5 } }).marks_obtained, 50);
  });
  test("per-criterion maxima, missing criteria and marks>total are rejected", () => {
    assert.throws(() => evaluations.resolveMarks({ scores: { problem: 16, design: 0, implementation: 0, testing: 0, documentation: 0, presentation: 0 } }), (e) => e.status === 422);
    assert.throws(() => evaluations.resolveMarks({ scores: { problem: 1 } }), (e) => e.status === 422);
    assert.throws(() => evaluations.resolveMarks({ marksObtained: 11, totalMarks: 10 }), (e) => e.status === 422);
    assert.throws(() => evaluations.resolveMarks({}), (e) => e.status === 422);
  });
  test("students cannot create or release; milestone/final shape is validated", async () => {
    const db = createFakeDb(() => okRows([]));
    await rejects(evaluations.createEvaluation(makeCtx("user", db), { projectId: ids.project, evaluationType: "final", marksObtained: 5, totalMarks: 10 }), 403);
    await rejects(evaluations.createEvaluation(makeCtx("worker", db), { projectId: ids.project, evaluationType: "milestone", marksObtained: 5, totalMarks: 10 }), 422);
    await rejects(evaluations.createEvaluation(makeCtx("worker", db), { projectId: ids.project, evaluationType: "final", milestoneId: ids.milestone, marksObtained: 5, totalMarks: 10 }), 422);
  });
  test("evaluator id is taken from the session", async () => {
    const db = createFakeDb(() => okRows([{ id: "e1", revision_number: 1 }]));
    await evaluations.createEvaluation(makeCtx("worker", db), { projectId: ids.project, evaluationType: "final", marksObtained: 80, totalMarks: 100, comments: "Strong final result" });
    assert.equal(db.calls[0].values.evaluator_id, ids.worker);
  });
  test("revision: only the original evaluator, only the current revision", async () => {
    let cur = { id: "e1", evaluator_id: ids.worker, is_current: true, project_id: ids.project, milestone_id: null, evaluation_type: "final", marks_obtained: 70, total_marks: 100, comments: "Initial comments okay" };
    const db = createFakeDb((c) => okRows([cur]));
    await rejects(evaluations.reviseEvaluation(makeCtx("admin", db), "e1", { marksObtained: 75 }), 403);
    cur = { ...cur, is_current: false };
    await rejects(evaluations.reviseEvaluation(makeCtx("worker", db), "e1", { marksObtained: 75 }), 409);
    cur = { ...cur, is_current: true };
    await evaluations.reviseEvaluation(makeCtx("worker", db), "e1", { marksObtained: 75 });
    const ins = db.calls.find((c) => c.action === "insert");
    assert.deepEqual([ins.values.marks_obtained, ins.values.total_marks], [75, 100]);
  });
  test("release: students refused, non-current refused, idempotent when already released", async () => {
    let ev = { id: "e1", is_current: true, released_to_students: false };
    const db = createFakeDb((c) => (c.action === "update" ? okRows([{ id: "e1" }]) : okRows([ev])));
    await rejects(evaluations.releaseEvaluation(makeCtx("user", db), "e1"), 403);
    ev = { ...ev, is_current: false };
    await rejects(evaluations.releaseEvaluation(makeCtx("worker", db), "e1"), 409);
    ev = { ...ev, is_current: true };
    await evaluations.releaseEvaluation(makeCtx("worker", db), "e1");
    assert.deepEqual(db.calls.find((c) => c.action === "update").values, { released_to_students: true });
    ev = { ...ev, released_to_students: true };
    const before = db.calls.length;
    await evaluations.releaseEvaluation(makeCtx("worker", db), "e1");
    assert.equal(db.calls.slice(before).some((c) => c.action === "update"), false);
  });
  test("list defaults to current revisions only", async () => {
    const db = createFakeDb(() => okRows([]));
    await evaluations.listEvaluations(makeCtx("user", db), { history: false }, { sortBy: "created_at", ascending: false, from: 0, to: 19 });
    assert.ok(hasFilter(db.calls[0], "eq", "is_current", true));
  });
});

describe("notifications", () => {
  test("list/count/mark are always scoped to the caller (cross-user access impossible)", async () => {
    const db = createFakeDb(() => okRows([{ id: "n1" }], 3));
    const ctx = makeCtx("user", db);
    await notifications.listNotifications(ctx, { unread: true }, { sortBy: "created_at", ascending: false, from: 0, to: 19 });
    await notifications.unreadCount(ctx);
    await notifications.markRead(ctx, "n1");
    await notifications.markAllRead(ctx);
    for (const c of db.calls) assert.ok(hasFilter(c, "eq", "recipient_id", ids.user), `${c.action} must filter by recipient`);
    assert.ok(hasFilter(db.calls[0], "eq", "is_read", false));
  });
  test("marking another user's notification → 404", async () => {
    const db = createFakeDb(() => okRows([]));
    await rejects(notifications.markRead(makeCtx("user", db), "n9"), 404);
  });
  test("the API never inserts notifications (DB triggers own creation)", async () => {
    const db = createFakeDb(() => okRows([]));
    const ctx = makeCtx("user", db);
    await notifications.unreadCount(ctx); await notifications.markAllRead(ctx);
    assert.equal(db.calls.some((c) => c.action === "insert"), false);
  });
});

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { createFakeDb, makeCtx, okRows, dbErr, ids } from "./helpers/fake-supabase.js";
import * as collab from "../../lib/services/collaboration.service.js";
import {
  parseLabels,
  parseUuidList,
  createTaskBody,
  updateTaskBody,
  createMeetingBody,
  updateDocFolderBody,
} from "../../lib/validations/collaboration.validation.js";
import { validate } from "../../lib/server/validation.js";

const rejects = async (p, status, code) => {
  const e = await p.then(() => null, (x) => x);
  assert.ok(e, "expected a rejection");
  assert.equal(e.status, status, `status: ${e.status} ${e.message}`);
  if (code) assert.equal(e.code, code);
};

const PROJ_ID = "10000000-0000-4000-8000-000000000001";
const TEAM_ID = "20000000-0000-4000-8000-000000000002";
const LEADER_ID = ids.user;
const MEMBER_ID = "30000000-0000-4000-8000-000000000003";
const SUP_ID = ids.worker;
const TASK_ID = "40000000-0000-4000-8000-000000000004";
const COMMENT_ID = "50000000-0000-4000-8000-000000000005";
const MEETING_ID = "60000000-0000-4000-8000-000000000006";

function baseProjectHandler(overrides = {}) {
  return (c) => {
    if (overrides[c.table]) {
      const res = overrides[c.table](c);
      if (res) return res;
    }
    if (c.table === "projects") {
      return okRows([{
        id: PROJ_ID,
        project_title: "ProjectVault Collaboration FYP",
        project_code: "FYP-2027-01",
        description: "End to end FYP management platform",
        category: "Web Application",
        project_status: "in_progress",
        proposal_status: "approved",
        team_id: TEAM_ID,
        assigned_supervisor_id: SUP_ID,
        expected_completion_date: "2027-06-01",
        department: { department_name: "Computer Science" },
        session: { session_name: "2026-2027" },
        team: { id: TEAM_ID, team_name: "Alpha Team", team_code: "TEAM-01" },
      }]);
    }
    if (c.table === "team_members") {
      return okRows([
        {
          student_id: LEADER_ID,
          member_role: "leader",
          status: "active",
          student: { id: LEADER_ID, full_name: "Usama Leader", email: "usama@uni.edu", registration_number: "24-CS-01", role: "user" },
        },
        {
          student_id: MEMBER_ID,
          member_role: "member",
          status: "active",
          student: { id: MEMBER_ID, full_name: "Faizan Member", email: "faizan@uni.edu", registration_number: "24-CS-02", role: "user" },
        },
      ]);
    }
    if (c.table === "profiles") {
      return okRows([
        { id: SUP_ID, full_name: "Dr. Ayesha", email: "ayesha@uni.edu", designation: "Associate Professor", role: "worker" },
      ]);
    }
    if (c.table.startsWith("rpc:")) return okRows([]);
    return okRows([]);
  };
}

describe("collaboration validation schemas & helpers", () => {
  test("parseLabels deduplicates, trims, and caps comma-separated labels cleanly", () => {
    assert.deepEqual(parseLabels("Backend, Backend , API, "), ["Backend", "API"]);
    assert.deepEqual(parseLabels("UI, Auth, Docs"), ["UI", "Auth", "Docs"]);
    assert.deepEqual(parseLabels(""), []);
  });

  test("parseUuidList extracts only valid unique UUIDs from comma-separated strings", () => {
    assert.deepEqual(parseUuidList(`${LEADER_ID}, ${LEADER_ID}, ${MEMBER_ID}, not-a-uuid`), [LEADER_ID, MEMBER_ID]);
    assert.deepEqual(parseUuidList(""), []);
  });

  test("createTaskBody enforces valid columns, priorities, and title length", () => {
    const ok = validate({
      title: "Implement Auth Guard",
      status: "in_progress",
      priority: "high",
      dueDate: "2027-05-01",
    }, createTaskBody);
    assert.equal(ok.status, "in_progress");
    assert.equal(ok.priority, "high");
    assert.throws(() => validate({ title: "a" }, createTaskBody));
    assert.throws(() => validate({ title: "Valid title", status: "unknown" }, createTaskBody));
  });

  test("updateTaskBody, createMeetingBody & updateDocFolderBody validate payloads", () => {
    assert.equal(validate({ status: "completed", position: 2 }, updateTaskBody).status, "completed");
    assert.equal(validate({ folderName: "Designs" }, updateDocFolderBody).folderName, "Designs");
    const mtg = validate({
      title: "Sprint 1 Review",
      scheduledAt: "2027-05-10T10:00:00Z",
      durationMinutes: 60,
    }, createMeetingBody);
    assert.equal(mtg.title, "Sprint 1 Review");
  });
});

describe("collaboration workspace read model & analytics", () => {
  test("computes real completion %, overdue tasks, member distribution, and role permissions", async () => {
    const tasks = [
      { id: TASK_ID, project_id: PROJ_ID, title: "Done task", status: "completed", priority: "high", assignee_id: LEADER_ID, due_date: "2026-01-01", created_at: "2027-01-01T10:00:00Z", updated_at: "2027-01-02T10:00:00Z", position: 0 },
      { id: "40000000-0000-4000-8000-000000000009", project_id: PROJ_ID, title: "Overdue task", status: "in_progress", priority: "critical", assignee_id: MEMBER_ID, due_date: "2020-01-01", created_at: "2027-01-01T11:00:00Z", updated_at: "2027-01-02T11:00:00Z", position: 1 },
    ];
    const db = createFakeDb(baseProjectHandler({
      project_tasks: () => okRows(tasks),
      milestones: () => okRows([{ id: "m1", title: "SRS", status: "pending", due_date: "2027-05-20", weight: 20 }]),
    }));

    const leaderWs = await collab.getProjectWorkspace(makeCtx("user", db, LEADER_ID), PROJ_ID);
    assert.equal(leaderWs.schemaReady, true);
    assert.equal(leaderWs.permissions.isLeader, true);
    assert.equal(leaderWs.permissions.canManageAllTasks, true);
    assert.equal(leaderWs.analytics.totalTasks, 2);
    assert.equal(leaderWs.analytics.completedTasks, 1);
    assert.equal(leaderWs.analytics.pendingTasks, 1);
    assert.equal(leaderWs.analytics.overdueTasks, 1);
    assert.equal(leaderWs.analytics.completionRate, 50);
    assert.equal(leaderWs.analytics.memberWorkload.length, 2);

    const supWs = await collab.getProjectWorkspace(makeCtx("worker", db, SUP_ID), PROJ_ID);
    assert.equal(supWs.permissions.isSupervisor, true);
    assert.equal(supWs.permissions.canEdit, true);
  });

  test("degrades gracefully with schemaReady: false when migration 041 is not yet applied", async () => {
    const db = createFakeDb(baseProjectHandler({
      project_tasks: () => dbErr("42P01", 'relation "public.project_tasks" does not exist'),
    }));
    const ws = await collab.getProjectWorkspace(makeCtx("user", db, LEADER_ID), PROJ_ID);
    assert.equal(ws.schemaReady, false);
    assert.deepEqual(ws.tasks, []);
    assert.equal(ws.analytics.totalTasks, 0);
  });

  test("blocks non-project users from mutating workspace tasks", async () => {
    const db = createFakeDb(baseProjectHandler());
    await rejects(
      collab.createTask(makeCtx("user", db, "99999999-0000-4000-8000-000000000099"), PROJ_ID, {
        title: "Unauthorized task",
      }),
      403
    );
  });
});

describe("collaboration tasks, comments, mentions, meetings & document organization", () => {
  test("createTask sets is_supervisor_assigned when created by supervisor and rejects non-project assignees", async () => {
    const db = createFakeDb(baseProjectHandler({
      project_tasks: (c) => {
        if (c.action === "insert") return okRows([{ id: TASK_ID, ...c.values, created_at: "2027-01-02T00:00:00Z", updated_at: "2027-01-02T00:00:00Z" }]);
        return okRows([]);
      },
    }));

    const task = await collab.createTask(makeCtx("worker", db, SUP_ID), PROJ_ID, {
      title: "Fix database indexing",
      assigneeId: MEMBER_ID,
      priority: "high",
      labels: "Database, Performance",
    });
    assert.equal(task.is_supervisor_task, true);
    assert.equal(task.assignee_id, MEMBER_ID);

    await rejects(
      collab.createTask(makeCtx("user", db, LEADER_ID), PROJ_ID, {
        title: "Invalid assignee task",
        assigneeId: "88888888-0000-4000-8000-000000000088",
      }),
      400
    );
  });

  test("deleteTask allows team leader / creator / supervisor, blocks other team members", async () => {
    const db = createFakeDb(baseProjectHandler({
      project_tasks: (c) => {
        if (c.action === "select") return okRows([{ id: TASK_ID, project_id: PROJ_ID, title: "Leader task", created_by: LEADER_ID }]);
        return okRows([{ id: TASK_ID }]);
      },
    }));

    await rejects(collab.deleteTask(makeCtx("user", db, MEMBER_ID), PROJ_ID, TASK_ID), 403);
    await collab.deleteTask(makeCtx("user", db, LEADER_ID), PROJ_ID, TASK_ID);
    const delCall = db.calls.find((c) => c.table === "project_tasks" && c.action === "delete");
    assert.ok(delCall, "leader delete executes DB delete");
  });

  test("addTaskComment resolves @mentions and sends notifications", async () => {
    const db = createFakeDb(baseProjectHandler({
      project_tasks: () => okRows([{ id: TASK_ID, project_id: PROJ_ID, title: "Auth API", assignee_id: MEMBER_ID, created_by: LEADER_ID }]),
      task_comments: (c) => {
        if (c.action === "insert") return okRows([{ id: COMMENT_ID, ...c.values, created_at: "2027-01-02T00:00:00Z" }]);
        return okRows([]);
      },
    }));

    const comment = await collab.addTaskComment(makeCtx("user", db, LEADER_ID), PROJ_ID, TASK_ID, {
      body: "Hey @faizan please review the endpoint",
    });
    assert.deepEqual(comment.mentioned_user_ids, [MEMBER_ID]);
    const notifyCall = db.calls.find((c) => c.table === "rpc:notify_workspace_users");
    assert.ok(notifyCall, "should notify mentioned member");
  });

  test("createMeeting validates scheduledAt and invites selected participants", async () => {
    const db = createFakeDb(baseProjectHandler({
      team_meetings: (c) => {
        if (c.action === "insert") return okRows([{ id: MEETING_ID, ...c.values }]);
        return okRows([]);
      },
    }));

    await rejects(
      collab.createMeeting(makeCtx("user", db, LEADER_ID), PROJ_ID, {
        title: "Bad Meeting",
        scheduledAt: "not-a-date",
      }),
      400
    );

    const meeting = await collab.createMeeting(makeCtx("user", db, LEADER_ID), PROJ_ID, {
      title: "Weekly Sync",
      scheduledAt: "2027-05-10T10:00:00Z",
      durationMinutes: 45,
      participantIds: `${MEMBER_ID},${SUP_ID}`,
    });
    assert.equal(meeting.id, MEETING_ID);
    const partInsert = db.calls.find((c) => c.table === "meeting_participants" && c.action === "insert");
    assert.ok(partInsert, "should insert meeting participants");
    assert.equal(partInsert.values.length, 3);
  });

  test("updateDocumentMeta updates folderName safely", async () => {
    const db = createFakeDb(baseProjectHandler({
      documents: () => okRows([{ id: "d1", project_id: PROJ_ID, file_name: "srs.pdf", folder_name: "Architecture", task_id: null }]),
    }));
    const updated = await collab.updateDocumentMeta(makeCtx("user", db, LEADER_ID), "d1", { folderName: "Architecture" });
    assert.equal(updated.folder_name, "Architecture");
  });
});

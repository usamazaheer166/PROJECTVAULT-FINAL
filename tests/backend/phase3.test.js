import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { createFakeDb, makeCtx, okRows, dbErr, ids, hasFilter } from "./helpers/fake-supabase.js";
import * as workspace from "../../lib/services/workspace.service.js";
import * as contact from "../../lib/services/contact.service.js";
import * as users from "../../lib/services/users.service.js";
import { EMAIL_RE, isValidEmail } from "../../lib/email.js";
import { v, validate } from "../../lib/server/validation.js";

const rejects = async (p, status, code) => {
  const e = await p.then(() => null, (x) => x);
  assert.ok(e, "expected a rejection");
  assert.equal(e.status, status, `status: ${e.status} ${e.message}`);
  if (code) assert.equal(e.code, code);
};

describe("workspace read model", () => {
  const tables = () => {
    const seen = [];
    const db = createFakeDb((c) => { seen.push(c.table); return okRows([]); });
    return { db, seen };
  };
  test("loads every collection with the CALLER's client; nothing client-supplied; notifications scoped to the caller", async () => {
    const { db, seen } = tables();
    const data = await workspace.getWorkspace(makeCtx("user", db));
    for (const t of ["profiles", "teams", "projects", "v_project_overview", "milestones", "submissions", "documents", "feedback", "evaluations", "v_project_activity", "notifications", "supervisor_assignments"]) assert.ok(seen.includes(t), `queries ${t}`);
    assert.ok(!seen.includes("v_supervisor_load"), "supervisor load is admin-only");
    const notif = db.calls.find((c) => c.table === "notifications");
    assert.ok(hasFilter(notif, "eq", "recipient_id"), "notifications filtered to the caller");
    assert.equal(data.role, "user");
    assert.deepEqual(data.truncated, []);
  });
  test("evaluations: only CURRENT revisions are requested; admin additionally loads supervisor load", async () => {
    const { db, seen } = tables();
    await workspace.getWorkspace(makeCtx("admin", db));
    assert.ok(seen.includes("v_supervisor_load"));
    assert.ok(hasFilter(db.calls.find((c) => c.table === "evaluations"), "eq", "is_current", true));
  });
  test("each collection is capped and a capped collection is reported (never silently truncated)", async () => {
    const full = Array.from({ length: workspace.WORKSPACE_LIMIT }, (_, i) => ({ id: String(i) }));
    const db = createFakeDb((c) => okRows(c.table === "projects" ? full : []));
    const data = await workspace.getWorkspace(makeCtx("admin", db));
    assert.deepEqual(data.truncated, ["projects"]);
    assert.ok(db.calls.filter((c) => c.table === "projects").every((c) => c.limit === workspace.WORKSPACE_LIMIT));
  });
  test("a failing query fails the whole load with a mapped API error (no partial dashboards)", async () => {
    const db = createFakeDb((c) => (c.table === "milestones" ? dbErr("42501", "denied") : okRows([])));
    await rejects(workspace.getWorkspace(makeCtx("user", db)), 403);
  });
  test("never selects storage paths or secrets (documents expose no file_path)", () => {
    const db = createFakeDb(() => okRows([]));
    return workspace.getWorkspace(makeCtx("user", db)).then(() => {
      const docs = db.calls.find((c) => c.table === "documents");
      assert.ok(!/file_path|storage_path/.test(docs.cols), docs.cols);
    });
  });
});

describe("contact messages (public form, migration 038)", () => {
  const b = { name: "Ayesha Khan", email: "Ayesha@Uni.edu.pk", institution: null, subject: "Demo request", message: "We would like a demo for our FYP office." };
  test("inserts ONLY fixed columns with a lower-cased e-mail; no client-chosen columns", async () => {
    const db = createFakeDb(() => okRows([]));
    const r = await contact.createContactMessage({ ...b, status: "archived", id: "x" }, db);
    assert.deepEqual(r, { received: true });
    const ins = db.calls.find((c) => c.table === "contact_messages" && c.action === "insert");
    assert.deepEqual(Object.keys(ins.values).sort(), ["email", "full_name", "institution", "message", "subject"]);
    assert.equal(ins.values.email, "ayesha@uni.edu.pk");
  });
  test("a database failure is surfaced, never reported as received", async () => {
    await rejects(contact.createContactMessage(b, createFakeDb(() => dbErr("23514", "constraint"))), 409);
  });
  test("only admins list/triage (service accepts the caller's RLS client; non-admin RLS returns nothing)", async () => {
    const db = createFakeDb(() => okRows([{ id: "m1", status: "new" }]));
    const rows = await contact.listContactMessages(makeCtx("admin", db), { status: "new" });
    assert.equal(rows.length, 1);
    assert.ok(hasFilter(db.calls[0], "eq", "status", "new"));
    const res = await contact.setContactStatus(makeCtx("admin", createFakeDb(() => okRows([{ id: "m1" }]))), "m1", "read");
    assert.deepEqual(res, { updated: true });
    const none = await contact.setContactStatus(makeCtx("user", createFakeDb(() => okRows([]))), "m1", "read");
    assert.deepEqual(none, { updated: false }, "RLS hides the row from non-admins -> nothing updated");
  });
});

describe("admin supervisor details (admin_update_supervisor_details RPC, migration 030)", () => {
  test("designation/expertise/capacity go through the RPC with normalised expertise", async () => {
    const db = createFakeDb((c) => {
      if (c.table === "rpc:admin_update_supervisor_details") return okRows([{ id: ids.user }]);
      if (c.table === "profiles") return okRows([{ id: ids.user, designation: "Lecturer", expertise: ["IoT"], supervision_capacity: 3, role: "worker", account_status: "active" }]);
      return okRows([]);
    });
    await users.adminUpdateUser(makeCtx("admin", db), ids.user, { designation: "Professor", expertise: " AI , ML ,AI, ", supervisionCapacity: 5 });
    const rpc = db.calls.find((c) => c.table === "rpc:admin_update_supervisor_details");
    assert.deepEqual(rpc.values, { p_user_id: ids.user, p_designation: "Professor", p_expertise: ["AI", "ML"], p_capacity: 5 });
  });
  test("unchanged fields are carried over from the current row (RPC sets all three at once)", async () => {
    const db = createFakeDb((c) => (c.table === "rpc:admin_update_supervisor_details" ? okRows([{}]) : okRows([{ id: ids.user, designation: "Lecturer", expertise: ["IoT"], supervision_capacity: 3 }])));
    await users.adminUpdateUser(makeCtx("admin", db), ids.user, { supervisionCapacity: 7 });
    const rpc = db.calls.find((c) => c.table === "rpc:admin_update_supervisor_details");
    assert.deepEqual(rpc.values, { p_user_id: ids.user, p_designation: "Lecturer", p_expertise: ["IoT"], p_capacity: 7 });
  });
  test("RPC refusal (target is not a supervisor / caller not admin) is surfaced as an error", async () => {
    const db = createFakeDb((c) => (c.table === "rpc:admin_update_supervisor_details" ? dbErr("42501", "not a supervisor") : okRows([{ id: ids.user }])));
    await rejects(users.adminUpdateUser(makeCtx("admin", db), ids.user, { designation: "X" }), 403);
  });
});

describe("strict e-mail validation (BUG-010) is shared by UI, auth and API", () => {
  const good = ["a@b.co", "first.last+tag@sub.uni.edu.pk", "o'brien@uni.edu", "x_y%z@d-1.example.org"];
  const bad = ["a@b..com", "a@.com", "a@b.", "a@b", ".a@b.co", "a.@b.co", "a..b@c.co", "a@-b.co", "a@b-.co", "a@b.c", "a b@c.co", "a@b@c.co", "", "@b.co", `${"x".repeat(65)}@b.co`];
  test("accepts normal addresses", () => { for (const e of good) assert.ok(isValidEmail(e), e); });
  test("rejects malformed addresses", () => { for (const e of bad) assert.ok(!isValidEmail(e), `should reject: ${e}`); });
  test("rejects non-strings and over-long values", () => { assert.ok(!isValidEmail(null)); assert.ok(!isValidEmail(`${"a".repeat(310)}@b.co`)); });
  test("API validator (validate) uses the same rule: 422 field error on a@b..com, accepts a@b.co", () => {
    const schema = { email: v.email() };
    assert.throws(() => validate({ email: "a@b..com" }, schema), (e) => e.status === 422 && e.details?.some((d) => d.field === "email"));
    assert.deepEqual(validate({ email: "a@b.co" }, schema), { email: "a@b.co" });
  });
});

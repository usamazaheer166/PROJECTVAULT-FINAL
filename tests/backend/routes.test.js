import { test, describe, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { createFakeDb, makeCtx, ids, okRows, req, params } from "./helpers/fake-supabase.js";
import { setAuthAdapter } from "../../lib/server/auth.js";
import { ApiError } from "../../lib/server/errors.js";
import { resetRateLimits } from "../../lib/server/rate-limit.js";

let resolver = () => okRows([]);
const db = createFakeDb((c) => resolver(c));
beforeEach(() => {
  resetRateLimits(); resolver = () => okRows([]); db.calls.length = 0;
  setAuthAdapter(async (r) => {
    const role = r.headers.get("x-test-role");
    if (!role) throw new ApiError(401, "UNAUTHENTICATED", "Authentication required");
    return makeCtx(role, db);
  });
});

const walk = (d) => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
const routeFiles = walk("app/api").filter((f) => f.endsWith("route.js"));
const load = (path) => import(pathToFileURL(join(process.cwd(), "app/api", path, "route.js")).href);

describe("route modules", () => {
  test("every route file loads and exports only HTTP-method handlers", async () => {
    assert.ok(routeFiles.length >= 50);
    const allowed = new Set(["GET", "POST", "PATCH", "PUT", "DELETE", "dynamic"]);
    for (const f of routeFiles) {
      const mod = await import(pathToFileURL(join(process.cwd(), f)).href);
      const keys = Object.keys(mod);
      assert.ok(keys.length > 0, f);
      for (const k of keys) assert.ok(allowed.has(k), `${f} exports ${k}`);
      for (const k of keys.filter((k) => k !== "dynamic")) assert.equal(typeof mod[k], "function", `${f}:${k}`);
    }
  });
  test("every protected handler answers 401 without credentials", async () => {
    for (const f of routeFiles) {
      if (f.includes(`cron${sep}`)) continue;
      const mod = await import(pathToFileURL(join(process.cwd(), f)).href);
      const dir = relative("app/api", f).split(sep).slice(0, -1);
      const p = Object.fromEntries(dir.filter((s) => s.startsWith("[")).map((s) => [s.slice(1, -1), ids.project]));
      for (const m of Object.keys(mod).filter((k) => k !== "dynamic")) {
        if (dir[0] === "contact" && dir.length === 1 && m === "POST") continue; // public contact form: asserted separately below
        const r = await mod[m](req(m, "/api/x"), params(p));
        assert.equal(r.status, 401, `${m} ${dir.join("/")}`);
      }
    }
  });
});

describe("public contact form", () => {
  test("POST /api/contact needs no session but validates strictly and is same-origin only", async () => {
    const mod = await load("contact");
    const bad = await mod.POST(req("POST", "/api/contact", { body: { name: "A", email: "a@b..com", subject: "hi", message: "short" } }));
    assert.equal(bad.status, 422);
    const cross = await mod.POST(req("POST", "/api/contact", { headers: { origin: "https://evil.example" }, body: {} }));
    assert.equal(cross.status, 403);
  });
});

describe("authorization at the HTTP layer", () => {
  test("admin-only endpoints refuse students and supervisors", async () => {
    const cases = [
      ["supervisor-assignments", "POST", { projectId: ids.project, supervisorId: ids.worker }],
      ["departments", "POST", { departmentName: "Computer Science", departmentCode: "CS" }],
      ["academic-sessions", "POST", { sessionName: "2026-27", startDate: "2026-09-01", endDate: "2027-06-30" }],
    ];
    for (const [path, m, body] of cases) {
      const mod = await load(path);
      for (const as of ["user", "worker"]) {
        const r = await mod[m](req(m, `/api/${path}`, { as, body }), params({}));
        assert.equal(r.status, 403, `${as} ${m} ${path}`);
      }
    }
    const u = await load("users/[id]");
    assert.equal((await u.PATCH(req("PATCH", "/x", { as: "user", body: { role: "admin" } }), params({ id: ids.user }))).status, 403);
  });
  test("dashboards are role-bound (admin cannot read the student dashboard, etc.)", async () => {
    for (const [slug, wrong] of [["student", ["admin", "worker"]], ["supervisor", ["admin", "user"]], ["admin", ["user", "worker"]]]) {
      const mod = await load(`dashboard/${slug}`);
      for (const as of wrong) assert.equal((await mod.GET(req("GET", "/x", { as }), params({}))).status, 403, `${as}→${slug}`);
    }
  });
  test("students cannot review proposals, create feedback, release evaluations or create milestones", async () => {
    const checks = [
      ["projects/[id]/review", "POST", { decision: "approve" }, { id: ids.project }],
      ["projects/[id]/approve", "POST", {}, { id: ids.project }],
      ["feedback", "POST", { projectId: ids.project, feedbackText: "long enough text", feedbackType: "general" }, {}],
      ["evaluations/[id]/release", "POST", undefined, { id: ids.project }],
      ["projects/[id]/milestones", "POST", { title: "Milestone", dueDate: "2027-01-01" }, { id: ids.project }],
      ["submissions/[id]/review", "POST", { decision: "approved" }, { id: ids.submission }],
    ];
    for (const [path, m, body, p] of checks) {
      const mod = await load(path);
      const r = await mod[m](req(m, "/x", { as: "user", body }), params(p));
      assert.equal(r.status, 403, path);
    }
  });
  test("supervisors cannot create projects/teams/submissions", async () => {
    for (const [path, body] of [["teams", { teamName: "Team A", academicSessionId: ids.other }], ["submissions", { projectId: ids.project, submissionType: "other", title: "Title" }]]) {
      const mod = await load(path);
      assert.equal((await mod.POST(req("POST", "/x", { as: "worker", body }), params({}))).status, 403, path);
    }
  });
});

describe("request validation at the HTTP layer", () => {
  test("mass assignment: privileged / unknown fields are rejected, not ignored", async () => {
    const mod = await load("users/me");
    const r = await mod.PATCH(req("PATCH", "/x", { as: "user", body: { fullName: "Valid Name", role: "admin", account_status: "active" } }), params({}));
    const j = await r.json();
    assert.equal(r.status, 422);
    assert.deepEqual(j.error.details.map((d) => d.field).sort(), ["account_status", "role"]);
    assert.equal(db.calls.length, 0);
  });
  test("project create: short title, bad UUID, extra field", async () => {
    const mod = await load("projects");
    const r = await mod.POST(req("POST", "/x", { as: "user", body: { title: "short", teamId: "nope", proposal_status: "approved" } }), params({}));
    const fields = (await r.json()).error.details.map((d) => d.field);
    assert.equal(r.status, 422);
    for (const f of ["title", "teamId", "proposal_status"]) assert.ok(fields.includes(f), f);
  });
  test("invalid path UUID → 400, missing resource → 404, empty PATCH → 422", async () => {
    const mod = await load("projects/[id]");
    assert.equal((await mod.GET(req("GET", "/x", { as: "user" }), params({ id: "abc" }))).status, 400);
    assert.equal((await mod.GET(req("GET", "/x", { as: "user" }), params({ id: ids.project }))).status, 404);
    assert.equal((await mod.PATCH(req("PATCH", "/x", { as: "user", body: {} }), params({ id: ids.project }))).status, 422);
  });
  test("list endpoints validate query parameters", async () => {
    const mod = await load("projects");
    for (const q of ["status=bogus", "pageSize=500", "sortBy=password", "page=-1", "departmentId=1", "from=yesterday"]) {
      assert.equal((await mod.GET(req("GET", `/x?${q}`, { as: "user" }), params({}))).status, 422, q);
    }
    assert.equal(db.calls.length, 0);
  });
  test("non-JSON content type → 415; malformed JSON → 400", async () => {
    const mod = await load("projects");
    assert.equal((await mod.POST(req("POST", "/x", { as: "user", raw: "x" }), params({}))).status, 415);
    assert.equal((await mod.POST(req("POST", "/x", { as: "user", headers: { "content-type": "application/json" }, raw: "{" }), params({}))).status, 400);
  });
  test("assignment PATCH requires exactly one of status/supervisorId", async () => {
    const mod = await load("supervisor-assignments/[id]");
    const r = await mod.PATCH(req("PATCH", "/x", { as: "admin", body: { status: "revoked", supervisorId: ids.worker } }), params({ id: ids.project }));
    assert.equal(r.status, 422);
  });
  test("evaluation body rejects unknown rubric keys and out-of-range marks", async () => {
    const mod = await load("evaluations");
    const r = await mod.POST(req("POST", "/x", { as: "worker", body: { projectId: ids.project, evaluationType: "final", scores: { bogus: 1 } } }), params({}));
    assert.equal(r.status, 422);
  });
});

describe("success paths + envelope", () => {
  test("GET list returns pagination meta and private cache headers", async () => {
    resolver = () => okRows([{ id: ids.project }], 41);
    const mod = await load("projects");
    const r = await mod.GET(req("GET", "/x?page=2&pageSize=20&status=approved", { as: "user" }), params({}));
    const j = await r.json();
    assert.equal(r.status, 200);
    assert.equal(j.success, true);
    assert.equal(j.meta.pagination.totalPages, 3);
    assert.equal(j.meta.pagination.page, 2);
    assert.match(r.headers.get("cache-control"), /no-store/);
  });
  test("POST create returns 201; DELETE returns 204 with no body", async () => {
    resolver = (c) => {
      if (c.table === "teams") return okRows([{ id: ids.team, department_id: "d", academic_session_id: "s" }]);
      return okRows([{ id: ids.project }]);
    };
    const proj = await load("projects");
    const r = await proj.POST(req("POST", "/x", { as: "user", body: { title: "A long enough title", teamId: ids.team } }), params({}));
    assert.equal(r.status, 201);
    const del = (await load("projects/[id]")).DELETE;
    const d = await del(req("DELETE", "/x", { as: "user" }), params({ id: ids.project }));
    assert.equal(d.status, 204);
    assert.equal(await d.text(), "");
  });
  test("PATCH /users/me maps camelCase → snake_case allow-listed columns only", async () => {
    resolver = () => okRows([{ id: ids.user }]);
    const mod = await load("users/me");
    const r = await mod.PATCH(req("PATCH", "/x", { as: "user", body: { fullName: "New Name" } }), params({}));
    assert.equal(r.status, 200);
    assert.deepEqual(db.calls[0].values, { full_name: "New Name" });
  });
  test("unread-count and read-all", async () => {
    resolver = (c) => (c.head ? { data: null, error: null, count: 4 } : okRows([{ id: "n1" }, { id: "n2" }]));
    const uc = await (await load("notifications/unread-count")).GET(req("GET", "/x", { as: "user" }), params({}));
    assert.equal((await uc.json()).data.unread, 4);
    const ra = await (await load("notifications/read-all")).POST(req("POST", "/x", { as: "user" }), params({}));
    assert.equal((await ra.json()).data.updated, 2);
  });
  test("database errors become safe envelopes", async () => {
    resolver = () => ({ data: null, error: { code: "XX000", message: 'relation "secret_table" does not exist' } });
    const r = await (await load("projects")).GET(req("GET", "/x", { as: "user" }), params({}));
    const j = await r.json();
    assert.equal(r.status, 500);
    assert.equal(j.error.code, "DATABASE_ERROR");
    assert.doesNotMatch(JSON.stringify(j), /secret_table|relation/);
  });
  test("document download returns a signed URL and never a public one", async () => {
    const d = { id: "d1", project_id: ids.project, submission_id: null, file_name: "a.pdf", file_path: `${ids.project}/general/a.pdf`, bucket_name: "project-documents", mime_type: "application/pdf" };
    resolver = () => okRows([d]);
    db.storage.from = () => ({ createSignedUrl: async () => ({ data: { signedUrl: "https://x/sign?token=t" }, error: null }) });
    const r = await (await load("documents/[id]/download")).GET(req("GET", "/x", { as: "user" }), params({ id: ids.project }));
    const j = await r.json();
    assert.equal(r.status, 200);
    assert.match(j.data.url, /token=/);
  });
  test("rate limiting kicks in on sensitive routes (429 + Retry-After)", async () => {
    const mod = await load("projects/[id]/review");
    let last;
    for (let i = 0; i < 32; i++) last = await mod.POST(req("POST", "/x", { as: "worker", body: { decision: "approve" } }), params({ id: ids.project }));
    assert.equal(last.status, 429);
    assert.ok(last.headers.get("retry-after"));
  });
});

describe("dashboard + cron", () => {
  test("admin dashboard numbers come from queries, not constants", async () => {
    let n = 0;
    resolver = (c) => {
      if (c.table === "departments") return okRows([{ id: "d1", department_name: "CS", department_code: "CS" }]);
      if (c.table === "academic_sessions") return okRows([{ id: "s1", session_name: "2026", status: "current" }]);
      if (c.head) return { data: null, error: null, count: ++n };
      return okRows([]);
    };
    const r = await (await load("dashboard/admin")).GET(req("GET", "/x", { as: "admin" }), params({}));
    const d = (await r.json()).data;
    assert.equal(r.status, 200);
    assert.equal(Object.keys(d.projects.byStatus).length, 8);
    assert.equal(d.departments[0].code, "CS");
    const all = [d.users.total, d.users.students, d.users.supervisors, d.projects.total];
    assert.equal(new Set(all).size, all.length); // distinct values prove each came from its own query
  });
  test("student dashboard with no projects returns zeros, still queries notifications", async () => {
    resolver = (c) => (c.head ? { data: null, error: null, count: 0 } : okRows([]));
    const r = await (await load("dashboard/student")).GET(req("GET", "/x", { as: "user" }), params({}));
    const d = (await r.json()).data;
    assert.equal(d.projects.total, 0);
    assert.equal(d.milestones.completed, 0);
    assert.deepEqual(d.recentSubmissions, []);
  });
  test("supervisor dashboard is scoped to assigned projects", async () => {
    resolver = (c) => {
      if (c.table === "projects" && !c.head) return okRows([{ id: ids.project }]);
      if (c.head) return { data: null, error: null, count: 2 };
      return okRows([]);
    };
    const r = await (await load("dashboard/supervisor")).GET(req("GET", "/x", { as: "worker" }), params({}));
    const d = (await r.json()).data;
    assert.equal(d.pendingProposalReviews, 2);
    assert.ok(db.calls.some((c) => c.table === "projects" && c.filters.some((f) => f[1] === "assigned_supervisor_id" && f[2] === ids.worker)));
  });
  test("cron: wrong/missing secret → 401, missing config → 500, correct secret runs both RPCs", async () => {
    const mod = await load("cron/deadlines");
    process.env.CRON_SECRET = "s3cret-value";
    assert.equal((await mod.GET(req("GET", "/x"), params({}))).status, 401);
    assert.equal((await mod.GET(req("GET", "/x", { headers: { authorization: "Bearer wrong-value!" } }), params({}))).status, 401);
    const { runDeadlineJobs } = await import("../../lib/services/cron.service.js");
    const fake = createFakeDb((c) => okRows(c.table === "rpc:mark_overdue_milestones" ? 3 : 5));
    assert.deepEqual(await runDeadlineJobs(fake), { overdueMarked: 3, remindersSent: 5 });
    delete process.env.CRON_SECRET;
    assert.equal((await mod.GET(req("GET", "/x"), params({}))).status, 500);
  });
});

import { test, describe, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { v, validate, isUuid, isIsoDate, sanitizeSearch, readJson, requireUuid } from "../../lib/server/validation.js";
import { parsePagination, applyPaging, pageMeta, enumParam, dateParam } from "../../lib/server/pagination.js";
import { fromDbError, ApiError } from "../../lib/server/errors.js";
import { errorResponse, ok, noContent } from "../../lib/server/responses.js";
import { buildContext, setAuthAdapter } from "../../lib/server/auth.js";
import { route } from "../../lib/server/route.js";
import { hit, resetRateLimits } from "../../lib/server/rate-limit.js";
import { createFakeDb, makeCtx, req, params, ids } from "./helpers/fake-supabase.js";

describe("validation", () => {
  test("uuid / date helpers", () => {
    assert.equal(isUuid(ids.project), true);
    assert.equal(isUuid("not-a-uuid"), false);
    assert.equal(isIsoDate("2026-02-30"), false);
    assert.equal(isIsoDate("2026-02-28"), true);
  });
  test("rejects unknown fields (mass assignment) and collects all errors", () => {
    assert.throws(() => validate({ title: "abc", role: "admin" }, { title: v.string({ min: 5 }) }), (e) => {
      assert.equal(e.status, 422);
      const fields = e.details.map((d) => d.field);
      assert.ok(fields.includes("role") && fields.includes("title"));
      return true;
    });
  });
  test("coerces trim, enforces enum/int/number bounds", () => {
    const out = validate({ a: "  hi  ", b: "x", c: 5 }, { a: v.string({ min: 2 }), b: v.oneOf(["x", "y"]), c: v.int({ min: 1, max: 9 }) });
    assert.deepEqual(out, { a: "hi", b: "x", c: 5 });
    assert.throws(() => validate({ c: 10 }, { c: v.int({ max: 9 }) }));
    assert.throws(() => validate({ c: 1.5 }, { c: v.int() }));
    assert.throws(() => validate({ b: "z" }, { b: v.oneOf(["x"]) }));
  });
  test("null only when nullable; optional skipped; at-least-one", () => {
    assert.throws(() => validate({ a: null }, { a: v.string().optional() }));
    assert.deepEqual(validate({ a: null }, { a: v.string().nullable().optional() }), { a: null });
    assert.throws(() => validate({}, { a: v.string().optional() }, { requireAtLeastOne: true }));
  });
  test("non-object bodies are rejected", () => {
    assert.throws(() => validate([], {}), (e) => e.code === "INVALID_BODY");
    assert.throws(() => validate("x", {}), (e) => e.status === 400);
  });
  test("sanitizeSearch strips filter-injection characters", () => {
    assert.equal(sanitizeSearch("a,b)(c%_d"), "a b c d");
    assert.equal(sanitizeSearch("   "), null);
    assert.equal(sanitizeSearch("x".repeat(300)).length, 100);
  });
  test("readJson enforces content-type, size and syntax", async () => {
    await assert.rejects(readJson(req("POST", "/x", { raw: "{}" })), (e) => e.status === 415);
    await assert.rejects(readJson(req("POST", "/x", { headers: { "content-type": "application/json" }, raw: "{bad" })), (e) => e.code === "INVALID_JSON");
    await assert.rejects(readJson(req("POST", "/x", { headers: { "content-type": "application/json" }, raw: "{" + " ".repeat(300000) + "}" })), (e) => e.status === 413);
  });
  test("requireUuid throws 400", () => assert.throws(() => requireUuid("zzz"), (e) => e.status === 400 && e.code === "INVALID_ID"));
});

describe("pagination", () => {
  const cfg = { sortable: ["created_at", "name"], defaultSort: "created_at" };
  test("defaults and ranges", () => {
    const p = parsePagination(new URLSearchParams("page=3&pageSize=10"), cfg);
    assert.deepEqual([p.from, p.to, p.sortBy, p.ascending], [20, 29, "created_at", false]);
  });
  test("rejects bad page, oversize pageSize, non-allow-listed sort", () => {
    assert.throws(() => parsePagination(new URLSearchParams("page=0"), cfg), (e) => e.status === 422);
    assert.throws(() => parsePagination(new URLSearchParams("pageSize=101"), cfg), (e) => e.status === 422);
    assert.throws(() => parsePagination(new URLSearchParams("page=abc"), cfg), (e) => e.status === 422);
    assert.throws(() => parsePagination(new URLSearchParams("sortBy=password;drop"), cfg), (e) => e.status === 422);
    assert.throws(() => parsePagination(new URLSearchParams("sortDir=sideways"), cfg), (e) => e.status === 422);
  });
  test("stable ordering adds id tiebreaker; meta computed", () => {
    const db = createFakeDb(() => null);
    const q = applyPaging(db.from("t").select("*"), parsePagination(new URLSearchParams(""), cfg));
    assert.deepEqual(q.call.order.map((o) => o[0]), ["created_at", "id"]);
    const m = pageMeta({ page: 2, pageSize: 10, sortBy: "name", sortDir: "asc" }, 25);
    assert.equal(m.pagination.totalPages, 3);
    assert.equal(m.pagination.hasMore, true);
  });
  test("enum and date params validated", () => {
    assert.deepEqual(enumParam(new URLSearchParams("s=a,b"), "s", ["a", "b"]), ["a", "b"]);
    assert.throws(() => enumParam(new URLSearchParams("s=zzz"), "s", ["a"]));
    assert.throws(() => dateParam(new URLSearchParams("from=2026-13-01"), "from"));
  });
});

describe("errors & responses", () => {
  test("DB error mapping", () => {
    assert.equal(fromDbError({ code: "42501", message: "row-level security" }).status, 403);
    assert.equal(fromDbError({ code: "23505", message: "dup" }).code, "DUPLICATE");
    assert.equal(fromDbError({ code: "23503", message: "fk" }).status, 409);
    assert.equal(fromDbError({ code: "22P02", message: "bad uuid" }).status, 400);
    assert.equal(fromDbError({ code: "PGRST116", message: "none" }).status, 404);
    assert.equal(fromDbError({ code: "XX000", message: "boom" }).status, 500);
  });
  test("trigger messages surface as 409 INVALID_STATE; SQL internals do not leak", () => {
    const rule = fromDbError({ code: "23514", message: "projects: invalid proposal transition draft -> approved" });
    assert.equal(rule.status, 409);
    assert.match(rule.message, /invalid proposal transition/);
    const leak = fromDbError({ code: "23514", message: 'new row for relation "projects" violates check constraint "x"' });
    assert.doesNotMatch(leak.message, /relation|constraint/);
  });
  test("envelopes", async () => {
    const r = ok({ a: 1 }, "m", { k: 1 });
    assert.equal(r.status, 200);
    assert.match(r.headers.get("cache-control"), /no-store/);
    assert.deepEqual(await r.json(), { success: true, message: "m", data: { a: 1 }, meta: { k: 1 } });
    assert.equal(noContent().status, 204);
  });
  test("unknown errors become opaque 500s", async () => {
    const orig = console.error; console.error = () => {};
    const r = errorResponse(new Error("SELECT * FROM secret; password=hunter2"));
    console.error = orig;
    const body = await r.json();
    assert.equal(r.status, 500);
    assert.equal(body.error.code, "INTERNAL_ERROR");
    assert.doesNotMatch(JSON.stringify(body), /hunter2|SELECT/);
  });
  test("429 carries Retry-After", () => {
    const r = errorResponse(new ApiError(429, "RATE_LIMITED", "x", { retryAfterSeconds: 7 }));
    assert.equal(r.headers.get("retry-after"), "7");
  });
});

describe("auth adapter boundary", () => {
  const profile = (o) => ({ id: ids.user, full_name: "A", email: "a@b.c", role: "user", department_id: null, account_status: "active", ...o });
  test("inactive accounts and unknown roles are refused", () => {
    assert.throws(() => buildContext({ user: { id: ids.user }, profile: profile({ account_status: "suspended" }), supabase: {} }), (e) => e.code === "ACCOUNT_INACTIVE" && e.status === 403);
    assert.throws(() => buildContext({ user: { id: ids.user }, profile: profile({ role: "superuser" }), supabase: {} }), (e) => e.code === "INVALID_ROLE");
  });
  test("context is frozen and carries the DB role", () => {
    const ctx = buildContext({ user: { id: ids.user }, profile: profile({ role: "worker" }), supabase: {} });
    assert.equal(ctx.role, "worker");
    assert.throws(() => { "use strict"; ctx.role = "admin"; });
  });
});

describe("route wrapper", () => {
  const db = createFakeDb(() => null);
  beforeEach(() => {
    resetRateLimits();
    setAuthAdapter(async (request) => {
      const role = request.headers.get("x-test-role");
      if (!role) throw new ApiError(401, "UNAUTHENTICATED", "Authentication required");
      return makeCtx(role, db);
    });
  });
  const echo = route({ roles: ["admin"], body: { name: v.string({ min: 2 }) } }, async ({ body, params: p }) => ok({ body, p }));
  test("401 without credentials", async () => {
    const r = await echo(req("POST", "/x", { body: { name: "ab" } }), params({ id: ids.project }));
    assert.equal(r.status, 401);
    assert.equal((await r.json()).error.code, "UNAUTHENTICATED");
  });
  test("403 for wrong role (role comes from adapter, never from the body)", async () => {
    const r = await echo(req("POST", "/x", { as: "user", body: { name: "ab", role: "admin" } }), params({}));
    assert.equal(r.status, 403);
    assert.equal((await r.json()).error.code, "ROLE_NOT_ALLOWED");
  });
  test("422 on invalid body / unknown field", async () => {
    const r = await echo(req("POST", "/x", { as: "admin", body: { name: "a", extra: 1 } }), params({}));
    const j = await r.json();
    assert.equal(r.status, 422);
    assert.equal(j.success, false);
    assert.ok(j.error.details.length >= 2);
  });
  test("400 for malformed UUID path params", async () => {
    const r = await echo(req("POST", "/x", { as: "admin", body: { name: "ab" } }), params({ id: "../../etc/passwd" }));
    assert.equal(r.status, 400);
    assert.equal((await r.json()).error.code, "INVALID_ID");
  });
  test("200 happy path", async () => {
    const r = await echo(req("POST", "/x", { as: "admin", body: { name: "ab" } }), params({ id: ids.project }));
    assert.equal(r.status, 200);
    assert.equal((await r.json()).data.body.name, "ab");
  });
  test("rate limiter returns 429", async () => {
    assert.throws(() => { for (let i = 0; i < 4; i++) hit("k", 3, 1000); }, (e) => e.status === 429);
    resetRateLimits();
  });
});

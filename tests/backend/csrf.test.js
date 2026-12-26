import { test, describe, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { assertSameOrigin } from "../../lib/server/csrf.js";
import { route } from "../../lib/server/route.js";
import { ok } from "../../lib/server/responses.js";
import { setAuthAdapter } from "../../lib/server/auth.js";
import { makeCtx, createFakeDb, okRows } from "./helpers/fake-supabase.js";
import { resetRateLimits } from "../../lib/server/rate-limit.js";

const mk = (method, headers = {}, url = "https://app.example.edu/api/x") => new Request(url, { method, headers });
const blocked = (r) => assert.throws(() => assertSameOrigin(r), (e) => e.status === 403 && /^CSRF_/.test(e.code));

describe("CSRF same-origin check", () => {
  test("GET/HEAD/OPTIONS are never checked (no state change)", () => {
    for (const m of ["GET", "HEAD", "OPTIONS"]) assertSameOrigin(mk(m, { origin: "https://evil.example" }));
  });
  test("state-changing methods: same Origin passes", () => {
    for (const m of ["POST", "PUT", "PATCH", "DELETE"]) assertSameOrigin(mk(m, { origin: "https://app.example.edu" }));
  });
  test("cross-site Origin is rejected for every state-changing method", () => {
    for (const m of ["POST", "PUT", "PATCH", "DELETE"]) blocked(mk(m, { origin: "https://evil.example" }));
  });
  test("look-alike hosts are rejected (suffix/prefix/port/scheme tricks)", () => {
    for (const o of ["https://app.example.edu.evil.example", "https://evilapp.example.edu", "https://app.example.edu:8443", "null"]) blocked(mk("POST", { origin: o }));
  });
  test("no Origin: Sec-Fetch-Site same-origin/none passes, cross-site/same-site rejected, neither header rejected", () => {
    assertSameOrigin(mk("POST", { "sec-fetch-site": "same-origin" }));
    assertSameOrigin(mk("POST", { "sec-fetch-site": "none" }));
    blocked(mk("POST", { "sec-fetch-site": "cross-site" }));
    blocked(mk("POST", { "sec-fetch-site": "same-site" }));
    blocked(mk("POST"));
  });
  test("x-forwarded-host (proxy) is honoured for the allowed origin", () => {
    assertSameOrigin(mk("POST", { origin: "https://public.example.edu", "x-forwarded-host": "public.example.edu" }, "http://internal:3000/api/x"));
  });
});

describe("route wrapper enforces CSRF before any work", () => {
  beforeEach(() => { resetRateLimits(); setAuthAdapter(async () => makeCtx("user", createFakeDb(() => okRows([])))); });
  const POST = route({}, async () => { hits += 1; return ok({ done: true }); });
  let hits = 0;
  test("cross-site POST is rejected with 403 and the handler never runs", async () => {
    hits = 0;
    const res = await POST(new Request("http://localhost/api/x", { method: "POST", headers: { origin: "https://evil.example", "content-type": "application/json" }, body: "{}" }));
    assert.equal(res.status, 403);
    assert.equal((await res.json()).error.code, "CSRF_ORIGIN_MISMATCH");
    assert.equal(hits, 0);
  });
  test("same-origin POST runs the handler", async () => {
    hits = 0;
    const res = await POST(new Request("http://localhost/api/x", { method: "POST", headers: { origin: "http://localhost" } }));
    assert.equal(res.status, 200);
    assert.equal(hits, 1);
  });
});

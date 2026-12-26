// HTTP-level tests of proxy.js + server-rendered route guards, running the real production Next.js server
// against the in-memory Supabase mock (port 54399). Run via: npm run test:integration (builds first).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createMock } from "./support/mock-supabase.mjs";

const MOCK_PORT = 54399, APP_PORT = 3107, APP = `http://127.0.0.1:${APP_PORT}`;
const COOKIE = "sb-127-auth-token"; // @supabase/ssr: sb-<first hostname label>-auth-token
let mock, server;

const cookieFor = (session) => `${COOKIE}=base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
const get = (path, cookie) => fetch(`${APP}${path}`, { redirect: "manual", headers: cookie ? { cookie } : {} });
const where = (res) => res.headers.get("location")?.replace(/^https?:\/\/[^/]+/, "");
const login = (id, opts) => cookieFor(mock.state.sessionFor(id, opts));

before(async () => {
  mock = createMock();
  await mock.listen(MOCK_PORT);
  const rootDir = fileURLToPath(new URL("..", import.meta.url));
  const nextBin = path.join(rootDir, "node_modules", "next", "dist", "bin", "next");
  server = spawn(process.execPath, [nextBin, "start", "-p", String(APP_PORT), "-H", "127.0.0.1"], {
    cwd: rootDir,
    env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${MOCK_PORT}`, NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-test-key", SUPABASE_SERVICE_ROLE_KEY: "service-role-test-key", NEXT_PUBLIC_SITE_URL: APP },
    stdio: "ignore",
  });
  for (let i = 0; i < 60; i++) { try { await fetch(APP); return; } catch { await new Promise((r) => setTimeout(r, 500)); } }
  throw new Error("next start did not come up");
});
after(async () => { server?.kill("SIGTERM"); await mock.close(); });

const users = {};
before(() => {
  users.student = mock.state.addUser({ email: "s@uni.edu", role: "user" });
  users.worker = mock.state.addUser({ email: "w@uni.edu", role: "worker" });
  users.admin = mock.state.addUser({ email: "a@uni.edu", role: "admin" });
  users.suspended = mock.state.addUser({ email: "x@uni.edu", role: "user", status: "suspended" });
  users.ghost = mock.state.addUser({ email: "g@uni.edu", profile: false });
});

test("#17 unauthenticated visitors cannot reach any protected route", async () => {
  for (const path of ["/student/dashboard", "/student/projects/p-01", "/supervisor/dashboard", "/admin/dashboard", "/admin/users", "/admin"]) {
    const res = await get(path);
    assert.equal(res.status, 307, path);
    assert.equal(where(res), `/login?next=${encodeURIComponent(path)}`, path);
    assert.match(res.headers.get("cache-control"), /no-store/);
  }
});

test("#11-#13 role matrix over HTTP: each role gets its own area and is bounced from the others", async () => {
  const cases = { student: ["user", "/student/dashboard", ["/admin/dashboard", "/supervisor/dashboard"]], worker: ["worker", "/supervisor/dashboard", ["/admin/users", "/student/team"]], admin: ["admin", "/admin/dashboard", ["/student/dashboard", "/supervisor/projects"]] };
  for (const [name, [, home, denied]] of Object.entries(cases)) {
    const cookie = login(users[name].id);
    const ok = await get(home, cookie);
    assert.equal(ok.status, 200, `${name} -> ${home}`);
    assert.match(ok.headers.get("cache-control"), /no-store/);
    for (const path of denied) { const res = await get(path, cookie); assert.equal(res.status, 307, `${name} -> ${path}`); assert.equal(where(res), home); }
  }
});

test("rendered dashboard shows the real profile, not sample data in the profile menu", async () => {
  const html = await (await get("/student/dashboard", login(users.student.id))).text();
  assert.match(html, /Test User/); // real profile name from the DB mock
});

test("#17 direct URL for a nested id route is protected too", async () => {
  const res = await get("/supervisor/projects/p-05", login(users.student.id));
  assert.equal(where(res), "/student/dashboard");
});

test("#20 suspended account is bounced to login with a reason; #19 missing profile likewise", async () => {
  assert.equal(where(await get("/student/dashboard", login(users.suspended.id))), "/login?error=suspended");
  assert.equal(where(await get("/student/dashboard", login(users.ghost.id))), "/login?error=missing_profile");
});

test("#9 session persistence + #10 expired access token is refreshed via refresh token (cookie rotated)", async () => {
  const cookie = login(users.student.id, { expSeconds: -60 });
  const res = await get("/student/dashboard", cookie);
  assert.equal(res.status, 200);
  assert.ok((res.headers.getSetCookie?.() || []).some((c) => c.startsWith(COOKIE)), "rotated session cookie expected");
});

test("#10 expired access token with an invalid refresh token is treated as signed out", async () => {
  const session = mock.state.sessionFor(users.student.id, { expSeconds: -60 });
  session.refresh_token = "rt-unknown";
  const res = await get("/student/dashboard", cookieFor(session));
  assert.equal(res.status, 307); assert.match(where(res), /^\/login/);
});

test("#8/#12 logout (revoked session) no longer opens protected pages", async () => {
  const cookie = login(users.worker.id);
  assert.equal((await get("/supervisor/dashboard", cookie)).status, 200);
  mock.state.revoked.add(users.worker.id); // what POST /auth/v1/logout?scope=global does server-side
  const after = await get("/supervisor/dashboard", cookie);
  assert.equal(after.status, 307); assert.match(where(after), /^\/login/);
  mock.state.revoked.delete(users.worker.id);
});

test("signed-in users are sent away from login/register/forgot-password to their own dashboard", async () => {
  const targets = { student: "/student/dashboard", worker: "/supervisor/dashboard", admin: "/admin/dashboard" };
  for (const [name, dest] of Object.entries(targets)) for (const page of ["/login", "/register", "/forgot-password"]) {
    const res = await get(page, login(users[name].id)); assert.equal(res.status, 307, `${name} ${page}`); assert.equal(where(res), dest);
  }
});

test("no redirect loop: a suspended user's stale cookie can still open /login", async () => {
  const res = await get("/login?error=suspended", login(users.suspended.id));
  assert.equal(res.status, 200); assert.match(await res.text(), /suspended/i);
});

test("#18 hostile ?next= values never reach the form as a redirect target", async () => {
  for (const next of ["//evil.com", "https://evil.com", "/%2F%2Fevil.com"]) {
    const res = await get(`/login?next=${encodeURIComponent(next)}`);
    assert.equal(res.status, 200);
    const html = await res.text();
    // The framework echoes the request URL in its router payload; what matters is that the form's `next` prop is unset.
    assert.ok(!/next\\?":\\?"[^"]*evil/.test(html), "hostile next must not become a form prop");
    assert.ok(!/href=\\?"[^"]*evil\.com/.test(html), "no link to the hostile host");
  }
});

test("registration page lists ACTIVE departments from the server only; no role selector exists", async () => {
  const html = await (await get("/register")).text();
  assert.match(html, /Computer Science/); assert.ok(!/Old Dept/.test(html));
  assert.ok(!/name="role"/i.test(html));
  assert.ok(!/service-role|SERVICE_ROLE/.test(html));
});

test("#8 reset-password without a recovery session shows the expired-link state; with a session shows the form", async () => {
  assert.match(await (await get("/reset-password")).text(), /Link expired/);
  assert.match(await (await get("/reset-password", login(users.student.id))).text(), /Choose a new password/);
});

test("e-mail link route: missing/invalid tokens fail safely and route recovery failures to forgot-password", async () => {
  assert.equal(where(await get("/auth/confirm")), "/login?error=link_expired");
  assert.equal(where(await get("/auth/confirm?token_hash=bad&type=signup")), "/login?error=link_expired");
  assert.equal(where(await get("/auth/confirm?token_hash=bad&type=recovery&next=/reset-password")), "/forgot-password?error=link_expired");
  assert.equal(where(await get("/auth/confirm?token_hash=bad&type=bogus")), "/login?error=link_expired");
  assert.match(await (await get("/forgot-password?error=link_expired")).text(), /invalid or has expired/);
});

test("public pages never call Supabase and the browser bundle never contains the service-role key", async () => {
  mock.state.log.length = 0;
  for (const p of ["/", "/about", "/features", "/how-it-works", "/contact"]) assert.equal((await get(p)).status, 200, p);
  assert.equal(mock.state.log.length, 0);
  const html = await (await get("/login")).text();
  assert.ok(!html.includes("service-role-test-key"));
  const chunks = [...html.matchAll(/\/_next\/static\/[^"']+\.js/g)].map((m) => m[0]);
  for (const c of new Set(chunks)) assert.ok(!(await (await fetch(APP + c)).text()).includes("service-role-test-key"), c);
});

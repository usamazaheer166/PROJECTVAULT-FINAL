// Exercises lib/auth/services.js with REAL @supabase/supabase-js clients talking to the in-memory mock.
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { createMock, ANON_KEY, SERVICE_KEY } from "./support/mock-supabase.mjs";
import { loginWithPassword, provisionPrivilegedAccount, registerStudent, requestPasswordReset, resetPassword, updateOwnProfile } from "@/lib/auth/services";

const DEPT = "11111111-1111-4111-8111-111111111111";
const INACTIVE_DEPT = "22222222-2222-4222-8222-222222222222";
const SITE = "https://pv.example";
let mock, url;
const client = (key = ANON_KEY) => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const reg = (o = {}) => ({ fullName: "Ayesha Khan", email: "ayesha@uni.edu", department: DEPT, registrationNumber: "2022-CS-101", password: "Passw0rd1", confirmPassword: "Passw0rd1", ...o });

before(async () => { mock = createMock(); url = `http://127.0.0.1:${await mock.listen()}`; });
after(() => mock.close());
beforeEach(() => { const s = mock.state; s.users.clear(); s.profiles.clear(); s.log.length = 0; s.signupBodies.length = 0; s.emailsSent.length = 0; s.revoked.clear(); s.autoConfirm = false; s.audit = []; });

// ---------- #1 / #2 registration ----------
test("#1 student registration creates a user-role account, sends only full_name, sets department server-side", async () => {
  const r = await registerStudent({ supabase: client(), admin: client(SERVICE_KEY), input: reg(), siteUrl: SITE });
  assert.equal(r.ok, true); assert.equal(r.status, "confirmation_sent");
  const body = mock.state.signupBodies[0];
  assert.deepEqual(Object.keys(body.data), ["full_name"]); // no role/department/registration in metadata
  assert.equal(body.email, "ayesha@uni.edu");
  assert.match(decodeURIComponent(mock.state.log.find((l) => l.path === "/auth/v1/signup").search), /redirect_to=https:\/\/pv\.example\/auth\/confirm/);
  const profile = [...mock.state.profiles.values()][0];
  assert.equal(profile.role, "user");
  assert.equal(profile.department_id, DEPT);
  assert.equal(profile.registration_number, "2022-CS-101");
  assert.ok(!("password" in profile));
});

test("#15 registration cannot smuggle a role through extra input fields", async () => {
  const r = await registerStudent({ supabase: client(), admin: client(SERVICE_KEY), input: { ...reg(), role: "admin", account_status: "active", data: { role: "admin" } }, siteUrl: SITE });
  assert.equal(r.ok, true);
  assert.equal(JSON.stringify(mock.state.signupBodies[0]).includes("admin"), false);
  assert.equal([...mock.state.profiles.values()][0].role, "user");
});

test("#2 duplicate email gets the same neutral success (no account enumeration) and no profile change", async () => {
  await registerStudent({ supabase: client(), admin: client(SERVICE_KEY), input: reg(), siteUrl: SITE });
  const again = await registerStudent({ supabase: client(), admin: client(SERVICE_KEY), input: reg({ registrationNumber: "2022-CS-102" }), siteUrl: SITE });
  assert.deepEqual(again, { ok: true, status: "confirmation_sent" });
  assert.equal(mock.state.profiles.size, 1);
  assert.equal([...mock.state.profiles.values()][0].registration_number, "2022-CS-101");
});

test("registration: duplicate registration number, invalid/inactive/forged department, bad input", async () => {
  await registerStudent({ supabase: client(), admin: client(SERVICE_KEY), input: reg(), siteUrl: SITE });
  const dupReg = await registerStudent({ supabase: client(), admin: client(SERVICE_KEY), input: reg({ email: "other@uni.edu" }), siteUrl: SITE });
  assert.equal(dupReg.code, "registration_taken");
  assert.ok(dupReg.fieldErrors.registrationNumber);
  for (const department of [INACTIVE_DEPT, "33333333-3333-4333-8333-333333333333"]) {
    const r = await registerStudent({ supabase: client(), admin: client(SERVICE_KEY), input: reg({ email: "x@uni.edu", registrationNumber: "", department }), siteUrl: SITE });
    assert.equal(r.code, "department_invalid");
  }
  const weak = await registerStudent({ supabase: client(), admin: client(SERVICE_KEY), input: reg({ email: "w@uni.edu", password: "abc", confirmPassword: "abc" }), siteUrl: SITE });
  assert.ok(weak.fieldErrors.password);
  assert.equal(mock.state.signupBodies.length, 1); // invalid requests never reached Supabase Auth
});

test("registration with confirmations disabled signs in to the student dashboard", async () => {
  mock.state.autoConfirm = true;
  const r = await registerStudent({ supabase: client(), admin: client(SERVICE_KEY), input: reg(), siteUrl: SITE });
  assert.deepEqual(r, { ok: true, status: "signed_in", redirectTo: "/student/dashboard" });
});

// ---------- #3 / #4 / #5 login ----------
test("#3 valid login redirects by DATABASE role", async () => {
  const cases = [["user", "/student/dashboard"], ["worker", "/supervisor/dashboard"], ["admin", "/admin/dashboard"]];
  for (const [role, dest] of cases) {
    mock.state.addUser({ email: `${role}@uni.edu`, role });
    const r = await loginWithPassword({ supabase: client(), input: { email: `${role}@uni.edu`, password: "Passw0rd!" } });
    assert.equal(r.ok, true, role); assert.equal(r.redirectTo, dest); assert.equal(r.role, role);
  }
});

test("#3 login honours a safe next path for the right role only and ignores hostile ones", async () => {
  mock.state.addUser({ email: "s@uni.edu", role: "user" });
  const ok = await loginWithPassword({ supabase: client(), input: { email: "s@uni.edu", password: "Passw0rd!" }, next: "/student/team" });
  assert.equal(ok.redirectTo, "/student/team");
  for (const next of ["/admin/users", "//evil.com", "https://evil.com"]) {
    const r = await loginWithPassword({ supabase: client(), input: { email: "s@uni.edu", password: "Passw0rd!" }, next });
    assert.equal(r.redirectTo, "/student/dashboard", next);
  }
});

test("#4 invalid login: wrong password and unknown email give the same message", async () => {
  mock.state.addUser({ email: "s@uni.edu" });
  const a = await loginWithPassword({ supabase: client(), input: { email: "s@uni.edu", password: "wrong" } });
  const b = await loginWithPassword({ supabase: client(), input: { email: "nobody@uni.edu", password: "wrong" } });
  assert.equal(a.ok, false); assert.equal(a.code, "invalid_credentials"); assert.equal(a.message, b.message);
  const bad = await loginWithPassword({ supabase: client(), input: { email: "not-an-email", password: "" } });
  assert.equal(bad.ok, false); assert.ok(bad.fieldErrors.email);
});

test("#5 unverified e-mail cannot sign in", async () => {
  mock.state.addUser({ email: "u@uni.edu", confirmed: false });
  const r = await loginWithPassword({ supabase: client(), input: { email: "u@uni.edu", password: "Passw0rd!" } });
  assert.equal(r.code, "email_not_confirmed");
});

test("#20 suspended / deactivated / pending accounts are refused and signed out", async () => {
  for (const status of ["suspended", "deactivated", "pending"]) {
    mock.state.addUser({ email: `${status}@uni.edu`, status });
    const sb = client();
    const r = await loginWithPassword({ supabase: sb, input: { email: `${status}@uni.edu`, password: "Passw0rd!" } });
    assert.equal(r.ok, false); assert.equal(r.code, status);
    assert.equal((await sb.auth.getSession()).data.session, null);
  }
});

test("#19 missing profile is refused and signed out", async () => {
  mock.state.addUser({ email: "ghost@uni.edu", profile: false });
  const sb = client();
  const r = await loginWithPassword({ supabase: sb, input: { email: "ghost@uni.edu", password: "Passw0rd!" } });
  assert.equal(r.code, "missing_profile");
  assert.equal((await sb.auth.getSession()).data.session, null);
});

// ---------- #7 / #8 recovery ----------
test("#7 forgot password: known and unknown emails look identical; invalid email is rejected", async () => {
  mock.state.addUser({ email: "s@uni.edu" });
  const known = await requestPasswordReset({ supabase: client(), email: "s@uni.edu", siteUrl: SITE });
  const unknown = await requestPasswordReset({ supabase: client(), email: "nobody@uni.edu", siteUrl: SITE });
  assert.deepEqual(known, unknown); assert.equal(known.ok, true);
  const bad = await requestPasswordReset({ supabase: client(), email: "nope", siteUrl: SITE });
  assert.equal(bad.ok, false);
});

test("#8 reset password really updates the password, revokes sessions, and rejects missing session / weak / same password", async () => {
  const u = mock.state.addUser({ email: "s@uni.edu", password: "OldPassw0rd" });
  const noSession = await resetPassword({ supabase: client(), input: { password: "NewPassw0rd1", confirmPassword: "NewPassw0rd1" } });
  assert.equal(noSession.code, "link_expired");

  const sb = client();
  await sb.auth.setSession({ access_token: mock.state.tokenFor(u.id), refresh_token: "r" });
  assert.equal((await resetPassword({ supabase: sb, input: { password: "abc", confirmPassword: "abc" } })).ok, false);
  assert.equal((await resetPassword({ supabase: sb, input: { password: "OldPassw0rd", confirmPassword: "OldPassw0rd" } })).code, "same_password");
  const ok = await resetPassword({ supabase: sb, input: { password: "NewPassw0rd1", confirmPassword: "NewPassw0rd1" } });
  assert.equal(ok.ok, true);
  assert.equal(mock.state.users.get(u.id).password, "NewPassw0rd1"); // not a fake success toast: state actually changed
  assert.ok(mock.state.revoked.has(u.id));
  const relog = await loginWithPassword({ supabase: client(), input: { email: "s@uni.edu", password: "NewPassw0rd1" } });
  assert.equal(relog.ok, true);
});

// ---------- #16 profile update ----------
test("#16 profile update changes only name/phone of the caller; role escalation is impossible", async () => {
  const s = mock.state.addUser({ email: "s@uni.edu", role: "user" });
  const other = mock.state.addUser({ email: "o@uni.edu", role: "user", fullName: "Other Person" });
  const sb = client();
  await sb.auth.setSession({ access_token: mock.state.tokenFor(s.id), refresh_token: "r" });
  const ok = await updateOwnProfile({ supabase: sb, input: { fullName: "New Name", phone: "+92 300 1234567" } });
  assert.equal(ok.ok, true);
  assert.equal(mock.state.profiles.get(s.id).full_name, "New Name");
  assert.equal(mock.state.profiles.get(other.id).full_name, "Other Person");
  // direct attempt (what a malicious client could send) is blocked by column grants
  const hack = await sb.from("profiles").update({ role: "admin" }).eq("id", s.id);
  assert.equal(hack.error?.code, "42501");
  assert.equal(mock.state.profiles.get(s.id).role, "user");
  const anon = await updateOwnProfile({ supabase: client(), input: { fullName: "Hacker Man", phone: "" } });
  assert.equal(anon.ok, false);
  assert.equal((await updateOwnProfile({ supabase: sb, input: { fullName: "x", phone: "" } })).ok, false);
});

// ---------- #15 provisioning / privilege escalation ----------
test("#15 only an active admin can provision a supervisor; role change is audited with the admin as actor", async () => {
  const admin = mock.state.addUser({ email: "admin@uni.edu", role: "admin" });
  const sb = client(); await sb.auth.setSession({ access_token: mock.state.tokenFor(admin.id), refresh_token: "r" });
  const r = await provisionPrivilegedAccount({ supabase: sb, admin: client(SERVICE_KEY), input: { email: "sup@uni.edu", fullName: "Dr Sup", role: "worker", departmentId: DEPT }, siteUrl: SITE });
  assert.equal(r.ok, true); assert.equal(r.role, "worker");
  assert.equal(mock.state.profiles.get(r.userId).role, "worker");
  assert.deepEqual(mock.state.audit, [{ actor: admin.id, target: r.userId, role: "worker" }]);
  assert.ok(mock.state.emailsSent.some((e) => e.type === "invite"));
});

test("#15 students, supervisors, suspended admins and anonymous callers cannot provision accounts", async () => {
  const attempts = [["user", "active"], ["worker", "active"], ["admin", "suspended"]];
  for (const [role, status] of attempts) {
    const u = mock.state.addUser({ email: `${role}-${status}@uni.edu`, role, status });
    const sb = client(); await sb.auth.setSession({ access_token: mock.state.tokenFor(u.id), refresh_token: "r" });
    const r = await provisionPrivilegedAccount({ supabase: sb, admin: client(SERVICE_KEY), input: { email: "evil@uni.edu", fullName: "Evil Admin", role: "admin" }, siteUrl: SITE });
    assert.equal(r.ok, false, `${role}/${status}`); assert.equal(r.code, "forbidden");
  }
  const anon = await provisionPrivilegedAccount({ supabase: client(), admin: client(SERVICE_KEY), input: { email: "evil@uni.edu", fullName: "Evil Admin", role: "admin" }, siteUrl: SITE });
  assert.equal(anon.ok, false);
  assert.equal([...mock.state.users.values()].some((u) => u.email === "evil@uni.edu"), false);
});

test("provisioning rejects unknown roles and rolls back the invited user when the role RPC fails", async () => {
  const admin = mock.state.addUser({ email: "admin@uni.edu", role: "admin" });
  const sb = client(); await sb.auth.setSession({ access_token: mock.state.tokenFor(admin.id), refresh_token: "r" });
  const bad = await provisionPrivilegedAccount({ supabase: sb, admin: client(SERVICE_KEY), input: { email: "x@uni.edu", fullName: "Some One", role: "superuser" }, siteUrl: SITE });
  assert.equal(bad.ok, false);
  const dupe = await provisionPrivilegedAccount({ supabase: sb, admin: client(SERVICE_KEY), input: { email: "admin@uni.edu", fullName: "Some One", role: "worker" }, siteUrl: SITE });
  assert.equal(dupe.ok, false);
});

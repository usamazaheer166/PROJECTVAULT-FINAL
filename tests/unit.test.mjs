import { test } from "node:test";
import assert from "node:assert/strict";
import { sanitizeNext, resolvePostLoginPath } from "@/lib/auth/redirects";
import { canAccessPath, hasPermission, isProtectedPath } from "@/lib/auth/permissions";
import { ROLES, dashboardFor, roleForPath } from "@/lib/auth/roles";
import { validateRegistration, validatePassword, validateEmail, validateLogin, validatePasswordReset, validateProfileUpdate } from "@/lib/auth/validation";
import { codeFromAuthError, messageFor } from "@/lib/auth/errors";
import { normalizeProfile, toViewer } from "@/lib/auth/profile";

const DEPT = "11111111-1111-4111-8111-111111111111";
const validReg = { fullName: "Ayesha Khan", email: "a@uni.edu", department: DEPT, registrationNumber: "2022-CS-101", password: "Passw0rd1", confirmPassword: "Passw0rd1" };

test("open redirect protection (#18)", () => {
  for (const bad of ["//evil.com", "https://evil.com", "/\\evil.com", "javascript:alert(1)", "/%2F%2Fevil.com", "/%5Cevil.com", "\\\\evil.com", "/a\nb", "http:evil.com", "", null, undefined, 42, "/javascript:x", "/login", "/auth/confirm", "/register?x=1"]) {
    assert.equal(sanitizeNext(bad), null, `should reject ${JSON.stringify(bad)}`);
  }
  assert.equal(sanitizeNext("/student/projects?q=a"), "/student/projects?q=a");
  assert.equal(sanitizeNext("/admin/users"), "/admin/users");
});

test("post-login redirect uses DB role, never the next URL alone", () => {
  assert.equal(resolvePostLoginPath("user", "/student/team"), "/student/team");
  assert.equal(resolvePostLoginPath("user", "/admin/users"), "/student/dashboard"); // role may not open it
  assert.equal(resolvePostLoginPath("worker", "/admin/dashboard"), "/supervisor/dashboard");
  assert.equal(resolvePostLoginPath("admin", "//evil.com"), "/admin/dashboard");
  assert.equal(resolvePostLoginPath("admin", undefined), "/admin/dashboard");
  assert.equal(resolvePostLoginPath("bogus", "/x"), "/login");
});

test("canonical role routing", () => {
  assert.equal(dashboardFor(ROLES.ADMIN), "/admin/dashboard");
  assert.equal(dashboardFor(ROLES.WORKER), "/supervisor/dashboard");
  assert.equal(dashboardFor(ROLES.USER), "/student/dashboard");
  assert.equal(roleForPath("/supervisor/projects/p-1"), "worker");
  assert.equal(roleForPath("/about"), null);
});

test("route access matrix (#11-#13)", () => {
  const paths = { admin: "/admin/users", worker: "/supervisor/projects", user: "/student/team" };
  for (const role of Object.keys(paths)) for (const [owner, path] of Object.entries(paths)) {
    assert.equal(canAccessPath(role, path), role === owner, `${role} -> ${path}`);
  }
  assert.equal(canAccessPath("user", "/adminx"), true); // not a protected prefix
  assert.equal(canAccessPath("user", "/admin"), false);
  assert.equal(canAccessPath(undefined, "/student/team"), false);
  assert.ok(isProtectedPath("/student") && !isProtectedPath("/studentship") && !isProtectedPath("/login"));
});

test("permissions: only admins may provision privileged accounts", () => {
  assert.equal(hasPermission("admin", "users.provision_supervisor"), true);
  assert.equal(hasPermission("worker", "users.provision_supervisor"), false);
  assert.equal(hasPermission("user", "users.provision_supervisor"), false);
  assert.equal(hasPermission("user", "nonexistent"), false);
});

test("registration validation", () => {
  assert.deepEqual(validateRegistration(validReg), {});
  assert.ok(validateRegistration({ ...validReg, fullName: "Al" }).fullName);
  assert.ok(validateRegistration({ ...validReg, email: "nope" }).email);
  assert.ok(validateRegistration({ ...validReg, department: "'; drop table--" }).department);
  assert.ok(validateRegistration({ ...validReg, department: "" }).department);
  assert.ok(validateRegistration({ ...validReg, registrationNumber: "a b" }).registrationNumber);
  assert.ok(validateRegistration({ ...validReg, confirmPassword: "x" }).confirmPassword);
  assert.ok(validateRegistration({ ...validReg, password: "short1", confirmPassword: "short1" }).password);
  assert.ok(validateRegistration({ ...validReg, password: "allletters", confirmPassword: "allletters" }).password);
  assert.ok(validatePassword("a1".repeat(40)));
  assert.equal(validatePassword("Passw0rd1"), null);
  assert.equal(validateEmail(" A@Uni.EDU "), null);
  assert.ok(validateEmail("a@b"));
});

test("login / reset / profile validation", () => {
  assert.ok(validateLogin({ email: "bad", password: "" }).email);
  assert.ok(validateLogin({ email: "a@b.co", password: "" }).password);
  assert.deepEqual(validateLogin({ email: "a@b.co", password: "x" }), {});
  assert.ok(validatePasswordReset({ password: "Passw0rd1", confirmPassword: "Other1234" }).confirmPassword);
  assert.deepEqual(validateProfileUpdate({ fullName: "Ayesha Khan", phone: "+92 300 1234567" }), {});
  assert.ok(validateProfileUpdate({ fullName: "Ayesha Khan", phone: "abc" }).phone);
});

test("error mapping is safe and specific", () => {
  assert.equal(codeFromAuthError({ code: "invalid_credentials" }), "invalid_credentials");
  assert.equal(codeFromAuthError({ message: "Email not confirmed" }), "email_not_confirmed");
  assert.equal(codeFromAuthError({ status: 429 }), "rate_limited");
  assert.equal(codeFromAuthError({ code: "otp_expired" }), "link_expired");
  assert.equal(codeFromAuthError({ name: "AuthRetryableFetchError", message: "fetch failed" }), "network");
  assert.equal(codeFromAuthError({ code: "weird" }), "generic");
  assert.ok(!/stack|supabase|postgres/i.test(messageFor("generic")));
});

test("profile normalisation never carries secrets and maps labels", () => {
  const p = normalizeProfile({ id: "1", full_name: "A B", email: "a@b.co", role: "worker", account_status: "active", department: [{ id: "d", department_name: "CS", department_code: "CS" }] });
  assert.equal(p.roleLabel, "Supervisor");
  assert.equal(toViewer(p).department, "CS");
  assert.deepEqual(Object.keys(p).filter((k) => /pass|token|secret/i.test(k)), []);
  assert.equal(normalizeProfile(null), null);
});

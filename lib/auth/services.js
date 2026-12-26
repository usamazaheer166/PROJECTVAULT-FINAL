/**
 * Authentication business logic with injected Supabase clients, so it is unit-testable
 * without Next.js. Server Actions in app/actions/auth.js are thin wrappers around these.
 * Every function returns { ok: boolean, code?, fieldErrors?, ... } and never throws for expected failures.
 */
import { codeFromAccountStatus, codeFromAuthError, messageFor } from "@/lib/auth/errors";
import { fetchOwnProfile } from "@/lib/auth/profile";
import { resolvePostLoginPath } from "@/lib/auth/redirects";
import { hasPermission } from "@/lib/auth/permissions";
import { dashboardFor } from "@/lib/auth/roles";
import {
  normalizeEmail, UUID_RE, validateEmail, validateLogin, validatePasswordReset,
  validateProfileUpdate, validateRegistration, validateFullName,
} from "@/lib/auth/validation";

const fail = (code, extra = {}) => ({ ok: false, code, message: messageFor(code), ...extra });
const log = (scope, err) => console.error(`[auth:${scope}]`, err?.code || err?.name || "error", err?.message || "");

export async function loginWithPassword({ supabase, input, next }) {
  const fieldErrors = validateLogin(input);
  if (Object.keys(fieldErrors).length) return fail("invalid_credentials", { fieldErrors, message: "Check the highlighted fields." });

  const { data, error } = await supabase.auth.signInWithPassword({ email: normalizeEmail(input.email), password: String(input.password) });
  if (error) {
    const code = codeFromAuthError(error);
    if (code === "generic" || code === "network") log("login", error);
    return fail(code);
  }

  let profile;
  try {
    profile = await fetchOwnProfile(supabase, data.user.id);
  } catch (err) {
    log("login-profile", err);
    await supabase.auth.signOut();
    return fail("generic");
  }
  if (!profile) {
    await supabase.auth.signOut();
    return fail("missing_profile");
  }
  const statusCode = codeFromAccountStatus(profile.accountStatus);
  if (statusCode || profile.accountStatus !== "active") {
    await supabase.auth.signOut();
    return fail(statusCode || "forbidden");
  }
  return { ok: true, role: profile.role, redirectTo: resolvePostLoginPath(profile.role, next) };
}

export async function registerStudent({ supabase, admin, input, siteUrl }) {
  const fieldErrors = validateRegistration(input);
  if (Object.keys(fieldErrors).length) return fail("generic", { fieldErrors, message: "Check the highlighted fields." });

  const email = normalizeEmail(input.email);
  const registrationNumber = String(input.registrationNumber || "").trim() || null;

  // Server-side validation of the department (never trust the client-supplied id).
  const { data: dept, error: deptError } = await admin.from("departments").select("id").eq("id", input.department).eq("status", "active").maybeSingle();
  if (deptError) { log("register-dept", deptError); return fail("generic"); }
  if (!dept) return fail("department_invalid", { fieldErrors: { department: messageFor("department_invalid") } });

  if (registrationNumber) {
    const { data: taken, error: regError } = await admin.from("profiles").select("id").eq("registration_number", registrationNumber).maybeSingle();
    if (regError) { log("register-reg", regError); return fail("generic"); }
    if (taken) return fail("registration_taken", { fieldErrors: { registrationNumber: messageFor("registration_taken") } });
  }

  // Only full_name travels as metadata. Role/department/registration in metadata are ignored by the DB trigger.
  const { data, error } = await supabase.auth.signUp({
    email,
    password: String(input.password),
    options: { data: { full_name: String(input.fullName).trim() }, emailRedirectTo: `${siteUrl}/auth/confirm` },
  });

  const neutral = { ok: true, status: "confirmation_sent" };
  if (error) {
    if (error.code === "user_already_exists" || /already registered/i.test(error.message || "")) return neutral; // do not reveal existing accounts
    const code = codeFromAuthError(error);
    if (code === "generic" || code === "network") log("register", error);
    return fail(code);
  }
  const user = data?.user;
  if (!user) return fail("generic");
  // With confirmations on, an already-registered email returns an obfuscated user with no identities.
  if (Array.isArray(user.identities) && user.identities.length === 0) return neutral;

  // Trusted write: department / registration number cannot be set by the student themselves.
  const { data: updated, error: updateError } = await admin
    .from("profiles").update({ department_id: dept.id, registration_number: registrationNumber })
    .eq("id", user.id).eq("role", "user").select("id").maybeSingle();
  if (updateError || !updated) {
    log("register-profile", updateError || { message: "profile row missing" });
    await admin.auth.admin.deleteUser(user.id).catch((e) => log("register-rollback", e));
    if (updateError?.code === "23505") return fail("registration_taken", { fieldErrors: { registrationNumber: messageFor("registration_taken") } });
    return fail("generic");
  }

  if (data.session) return { ok: true, status: "signed_in", redirectTo: dashboardFor("user") }; // confirmations disabled
  return neutral;
}

export async function requestPasswordReset({ supabase, email, siteUrl }) {
  const problem = validateEmail(email);
  if (problem) return fail("generic", { fieldErrors: { email: problem }, message: problem });
  const { error } = await supabase.auth.resetPasswordForEmail(normalizeEmail(email), { redirectTo: `${siteUrl}/auth/confirm?next=/reset-password` });
  if (error) {
    const code = codeFromAuthError(error);
    if (code === "rate_limited" || code === "network") return fail(code);
    log("forgot", error); // unknown emails must look identical to known ones
  }
  return { ok: true };
}

export async function resetPassword({ supabase, input }) {
  const fieldErrors = validatePasswordReset(input);
  if (Object.keys(fieldErrors).length) return fail("weak_password", { fieldErrors, message: "Check the highlighted fields." });
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData?.user) return fail("link_expired");
  const { error } = await supabase.auth.updateUser({ password: String(input.password) });
  if (error) {
    const code = codeFromAuthError(error);
    if (code === "generic" || code === "network") log("reset", error);
    return fail(code === "session_expired" ? "link_expired" : code);
  }
  await supabase.auth.signOut({ scope: "global" }).catch((e) => log("reset-signout", e)); // revoke every session after a reset
  return { ok: true };
}

export async function updateOwnProfile({ supabase, input }) {
  const fieldErrors = validateProfileUpdate(input);
  if (Object.keys(fieldErrors).length) return fail("generic", { fieldErrors, message: "Check the highlighted fields." });
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData?.user) return fail("session_expired");
  // Only whitelisted columns; the DB also restricts UPDATE to these via GRANT + guard trigger.
  const patch = { full_name: String(input.fullName).trim(), phone: String(input.phone || "").trim() || null };
  const { data, error } = await supabase.from("profiles").update(patch).eq("id", userData.user.id).select("id").maybeSingle();
  if (error) { log("profile", error); return fail(error.code === "42501" ? "forbidden" : "generic"); }
  if (!data) return fail("forbidden");
  return { ok: true };
}

/**
 * Trusted provisioning of supervisor/admin accounts. The caller is re-verified as an ACTIVE admin from the
 * database on every call; the role change itself runs under the admin's own session via the audited RPC.
 */
export async function provisionPrivilegedAccount({ supabase, admin, input, siteUrl }) {
  const { data: userData } = await supabase.auth.getUser();
  if (!userData?.user) return fail("session_expired");
  let caller;
  try { caller = await fetchOwnProfile(supabase, userData.user.id); } catch (e) { log("provision-caller", e); return fail("generic"); }
  if (!caller || caller.accountStatus !== "active" || !hasPermission(caller.role, "users.provision_supervisor")) return fail("forbidden");

  const role = input.role === "admin" ? "admin" : input.role === "worker" ? "worker" : null;
  if (!role) return fail("forbidden", { message: "Only supervisor (worker) or admin accounts can be provisioned here." });
  const fieldErrors = {};
  const emailProblem = validateEmail(input.email); if (emailProblem) fieldErrors.email = emailProblem;
  const nameProblem = validateFullName(input.fullName); if (nameProblem) fieldErrors.fullName = nameProblem;
  if (input.departmentId && !UUID_RE.test(String(input.departmentId))) fieldErrors.departmentId = "Choose a valid department.";
  if (Object.keys(fieldErrors).length) return fail("generic", { fieldErrors, message: "Check the highlighted fields." });

  if (input.departmentId) {
    const { data: dept } = await admin.from("departments").select("id").eq("id", input.departmentId).eq("status", "active").maybeSingle();
    if (!dept) return fail("department_invalid");
  }

  const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(normalizeEmail(input.email), {
    data: { full_name: String(input.fullName).trim() },
    redirectTo: `${siteUrl}/auth/confirm?next=/reset-password`,
  });
  if (inviteError || !invited?.user) {
    if (inviteError?.code === "email_exists" || /already/i.test(inviteError?.message || "")) return fail("generic", { message: "An account with this email already exists." });
    log("provision-invite", inviteError); return fail("generic");
  }
  const newId = invited.user.id;

  // Audited path: runs as the calling admin (audit_logs.actor_id = admin). The DB re-checks is_admin() itself.
  const { error: roleError } = await supabase.rpc("admin_set_user_role", { p_user_id: newId, p_role: role });
  if (roleError) {
    log("provision-role", roleError);
    await admin.auth.admin.deleteUser(newId).catch((e) => log("provision-rollback", e));
    return fail("generic");
  }
  if (input.departmentId) {
    const { error: detailsError } = await supabase.rpc("admin_update_profile_details", { p_user_id: newId, p_department_id: input.departmentId, p_registration_number: null });
    if (detailsError) log("provision-dept", detailsError); // non-fatal: admin can set it later
  }
  return { ok: true, userId: newId, role };
}

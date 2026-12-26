import { one, many } from "./_shared.js";
import { applyPaging } from "../server/pagination.js";
import { assertDb, forbidden, badRequest } from "../server/errors.js";
import { sanitizeSearch } from "../server/validation.js";

// registration_number/phone are only returned to callers who can see the row (RLS) — select explicit columns.
const PUBLIC_COLS = "id, full_name, email, role, department_id, registration_number, account_status, avatar_url, created_at";
const ME_COLS = `${PUBLIC_COLS}, phone, updated_at, department:departments(id, department_name, department_code)`;

export const getMe = (ctx) => one(ctx.supabase.from("profiles").select(ME_COLS).eq("id", ctx.user.id), "Profile");

/** Self-service update: ONLY full_name, phone, avatar_url (column GRANT in migration 024 enforces the same). */
export async function updateMe(ctx, fields) {
  return one(ctx.supabase.from("profiles").update(fields).eq("id", ctx.user.id).select(ME_COLS), "Profile");
}

export async function listUsers(ctx, f, paging) {
  let q = ctx.supabase.from("profiles").select(`${PUBLIC_COLS}, department:departments(id, department_name, department_code)`, { count: "exact" });
  if (f.role) q = q.in("role", f.role);
  if (f.status) q = q.in("account_status", f.status);
  if (f.departmentId) q = q.eq("department_id", f.departmentId);
  const s = sanitizeSearch(f.search);
  if (s) q = q.or(`full_name.ilike.%${s}%,email.ilike.%${s}%,registration_number.ilike.%${s}%`);
  return many(applyPaging(q, paging), "Listing users");
}

export const getUser = (ctx, id) => one(ctx.supabase.from("profiles").select(`${PUBLIC_COLS}, department:departments(id, department_name, department_code)`).eq("id", id), "User");

/**
 * Admin-only management. Role/status/department changes go through the DB RPCs (migration 023), which re-check
 * admin-ness, forbid self-demotion and keep integrity. Callers must pass role === admin (enforced by the route).
 */
export async function adminUpdateUser(ctx, id, body) {
  if (ctx.role !== "admin") throw forbidden();
  const target = await getUser(ctx, id);
  if (body.role !== undefined && body.role !== target.role) {
    if (id === ctx.user.id) throw badRequest("You cannot change your own role", null, "SELF_ROLE_CHANGE");
    assertDb(await ctx.supabase.rpc("admin_set_user_role", { p_user_id: id, p_role: body.role }), "Changing role");
  }
  if (body.accountStatus !== undefined && body.accountStatus !== target.account_status) {
    if (id === ctx.user.id) throw badRequest("You cannot change your own account status", null, "SELF_STATUS_CHANGE");
    assertDb(await ctx.supabase.rpc("admin_set_account_status", { p_user_id: id, p_status: body.accountStatus }), "Changing status");
  }
  if (body.departmentId !== undefined || body.registrationNumber !== undefined) {
    // The RPC sets both columns; preserve whichever one the caller did not send.
    assertDb(await ctx.supabase.rpc("admin_update_profile_details", {
      p_user_id: id,
      p_department_id: body.departmentId !== undefined ? body.departmentId : target.department_id,
      p_registration_number: body.registrationNumber !== undefined ? body.registrationNumber : target.registration_number,
    }), "Updating profile details");
  }
  if (body.designation !== undefined || body.expertise !== undefined || body.supervisionCapacity !== undefined) {
    const cur = assertDb(await ctx.supabase.from("profiles").select("designation, expertise, supervision_capacity").eq("id", id).maybeSingle(), "Loading supervisor details").data || {};
    const expertise = body.expertise !== undefined
      ? [...new Set(String(body.expertise).split(",").map((x) => x.trim()).filter(Boolean))].slice(0, 20).map((x) => x.slice(0, 40))
      : cur.expertise || [];
    // The RPC (migration 030) re-checks admin-ness and that the target is a supervisor; it sets all three columns at once.
    assertDb(await ctx.supabase.rpc("admin_update_supervisor_details", {
      p_user_id: id,
      p_designation: body.designation !== undefined ? body.designation : cur.designation ?? null,
      p_expertise: expertise,
      p_capacity: body.supervisionCapacity !== undefined ? body.supervisionCapacity : cur.supervision_capacity ?? null,
    }), "Updating supervisor details");
  }
  return getUser(ctx, id);
}

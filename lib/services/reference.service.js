import { one, many, mapFields } from "./_shared.js";
import { applyPaging } from "../server/pagination.js";
import { sanitizeSearch } from "../server/validation.js";
import { assertDb } from "../server/errors.js";

const DEPT_COLS = "id, department_name, department_code, description, status, created_at, updated_at";
const SESSION_COLS = "id, session_name, start_date, end_date, status, created_at, updated_at";

export async function listDepartments(ctx, f, paging) {
  let q = ctx.supabase.from("departments").select(DEPT_COLS, { count: "exact" }); // RLS: non-admins only see active
  if (f.status) q = q.in("status", f.status);
  const s = sanitizeSearch(f.search);
  if (s) q = q.or(`department_name.ilike.%${s}%,department_code.ilike.%${s}%`);
  return many(applyPaging(q, paging), "Listing departments");
}
export const createDepartment = async (ctx, b) =>
  one(ctx.supabase.from("departments").insert(mapFields(b, { departmentName: "department_name", departmentCode: "department_code", description: "description", status: "status" })).select(DEPT_COLS), "Department");
export const updateDepartment = (ctx, id, b) =>
  one(ctx.supabase.from("departments").update(mapFields(b, { departmentName: "department_name", departmentCode: "department_code", description: "description", status: "status" })).eq("id", id).select(DEPT_COLS), "Department");

export async function listSessions(ctx, f, paging) {
  let q = ctx.supabase.from("academic_sessions").select(SESSION_COLS, { count: "exact" }); // RLS hides archived from non-admins
  if (f.status) q = q.in("status", f.status);
  return many(applyPaging(q, paging), "Listing academic sessions");
}
export const createSession = (ctx, b) =>
  one(ctx.supabase.from("academic_sessions").insert(mapFields(b, { sessionName: "session_name", startDate: "start_date", endDate: "end_date", status: "status" })).select(SESSION_COLS), "Academic session");
export const updateSession = (ctx, id, b) =>
  one(ctx.supabase.from("academic_sessions").update(mapFields(b, { sessionName: "session_name", startDate: "start_date", endDate: "end_date", status: "status" })).eq("id", id).select(SESSION_COLS), "Academic session");

export async function getCurrentSession(ctx) {
  const res = assertDb(await ctx.supabase.from("academic_sessions").select(SESSION_COLS).eq("status", "current").maybeSingle(), "Loading current session");
  return res.data;
}

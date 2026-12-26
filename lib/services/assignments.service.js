import { one, many } from "./_shared.js";
import { applyPaging } from "../server/pagination.js";
import { assertDb, notFound, invalidState } from "../server/errors.js";
import { auditEvent } from "../server/audit.js";

const COLS = `id, project_id, supervisor_id, assigned_by, assignment_status, assigned_at, ended_at,
  project:projects(id, project_title, project_code, project_status),
  supervisor:profiles!supervisor_assignments_supervisor_id_fkey(id, full_name, email)`;

export async function listAssignments(ctx, f, paging) {
  let q = ctx.supabase.from("supervisor_assignments").select(COLS, { count: "exact" });
  if (f.status) q = q.in("assignment_status", f.status);
  if (f.projectId) q = q.eq("project_id", f.projectId);
  if (f.supervisorId) q = q.eq("supervisor_id", f.supervisorId);
  return many(applyPaging(q, paging), "Listing assignments");
}
export const getAssignment = (ctx, id) => one(ctx.supabase.from("supervisor_assignments").select(COLS).eq("id", id), "Assignment");

/** (Re)assign via RPC: atomic, keeps history, validates worker role + admin (migration 023). */
export async function assign(ctx, projectId, supervisorId) {
  const res = assertDb(await ctx.supabase.rpc("assign_supervisor", { p_project_id: projectId, p_supervisor_id: supervisorId }), "Assigning supervisor");
  const id = res.data?.id;
  if (!id) throw notFound("Assignment");
  auditEvent(ctx, "assignment.assign", { type: "project", id: projectId }, { supervisorId });
  return getAssignment(ctx, id);
}

/** Only status can change (DB trigger). Allowed here: active → completed | revoked. `reassigned` is RPC-only. */
export async function closeAssignment(ctx, id, status) {
  const current = await getAssignment(ctx, id);
  if (current.assignment_status !== "active") throw invalidState("Only an active assignment can be closed");
  await one(ctx.supabase.from("supervisor_assignments").update({ assignment_status: status }).eq("id", id).select("id"), "Assignment");
  auditEvent(ctx, `assignment.${status}`, { type: "assignment", id });
  return getAssignment(ctx, id);
}

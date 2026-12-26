import { one, many } from "./_shared.js";
import { applyPaging } from "../server/pagination.js";
import { assertDb, forbidden } from "../server/errors.js";

const COLS = `id, project_id, milestone_id, submission_id, supervisor_id, student_id, feedback_text, feedback_type, supersedes_id, created_at,
  supervisor:profiles!feedback_supervisor_id_fkey(id, full_name)`;

/** RLS: students see team-wide rows + rows addressed to them; supervisors/admins see per project. */
export async function listFeedback(ctx, f, paging) {
  let q = ctx.supabase.from("feedback").select(COLS, { count: "exact" });
  if (f.projectId) q = q.eq("project_id", f.projectId);
  if (f.milestoneId) q = q.eq("milestone_id", f.milestoneId);
  if (f.submissionId) q = q.eq("submission_id", f.submissionId);
  if (f.type) q = q.in("feedback_type", f.type);
  const res = await many(applyPaging(q, paging), "Listing feedback");
  // One extra query (no N+1): which of the returned rows have been superseded by a correction?
  const ids = res.rows.map((r) => r.id);
  let superseded = new Set();
  if (ids.length) {
    const s = assertDb(await ctx.supabase.from("feedback").select("supersedes_id").in("supersedes_id", ids), "Checking corrections").data || [];
    superseded = new Set(s.map((x) => x.supersedes_id));
  }
  return { rows: res.rows.map((r) => ({ ...r, is_superseded: superseded.has(r.id) })), total: res.total };
}
export const getFeedback = (ctx, id) => one(ctx.supabase.from("feedback").select(COLS).eq("id", id), "Feedback");

/** Supervisor only (RLS + validate_feedback trigger: must be the ACTIVE assigned supervisor). */
export async function createFeedback(ctx, b, supersedesId = null) {
  if (ctx.role !== "worker") throw forbidden("Only the assigned supervisor can create feedback");
  return one(ctx.supabase.from("feedback").insert({
    project_id: b.projectId, milestone_id: b.milestoneId ?? null, submission_id: b.submissionId ?? null,
    student_id: b.studentId ?? null, supervisor_id: ctx.user.id, feedback_text: b.feedbackText,
    feedback_type: b.feedbackType, supersedes_id: supersedesId,
  }).select(COLS), "Feedback");
}

/** Feedback is append-only: a "patch" inserts a corrected row that supersedes the original (own feedback only). */
export async function correctFeedback(ctx, id, b) {
  const original = await getFeedback(ctx, id);
  if (original.supervisor_id !== ctx.user.id) throw forbidden("You can only correct your own feedback");
  return createFeedback(ctx, {
    projectId: original.project_id, milestoneId: original.milestone_id, submissionId: original.submission_id,
    studentId: original.student_id, feedbackText: b.feedbackText ?? original.feedback_text,
    feedbackType: b.feedbackType ?? original.feedback_type,
  }, original.id);
}

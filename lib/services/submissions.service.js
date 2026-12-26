import { one, many } from "./_shared.js";
import { applyPaging } from "../server/pagination.js";
import { assertDb, forbidden, invalidState, validationFailed } from "../server/errors.js";
import { SUBMISSION_TRANSITIONS } from "../server/constants.js";
import { auditEvent } from "../server/audit.js";

const COLS = `id, project_id, milestone_id, submitted_by, submission_type, title, description, submission_status,
  revision_number, submitted_at, reviewed_by, reviewed_at, created_at,
  submitter:profiles!submissions_submitted_by_fkey(id, full_name),
  project:projects(id, project_title, project_code)`;

export async function listSubmissions(ctx, f, paging) {
  let q = ctx.supabase.from("submissions").select(COLS, { count: "exact" });
  if (f.projectId) q = q.eq("project_id", f.projectId);
  if (f.milestoneId) q = q.eq("milestone_id", f.milestoneId);
  if (f.status) q = q.in("submission_status", f.status);
  if (f.type) q = q.in("submission_type", f.type);
  if (f.from) q = q.gte("submitted_at", f.from);
  if (f.to) q = q.lte("submitted_at", `${f.to}T23:59:59.999Z`);
  return many(applyPaging(q, paging), "Listing submissions");
}

export async function getSubmission(ctx, id) {
  const s = await one(ctx.supabase.from("submissions").select(COLS).eq("id", id), "Submission");
  const docs = assertDb(await ctx.supabase.from("documents").select("id, file_name, file_type, mime_type, file_size, document_category, created_at").eq("submission_id", id).order("created_at"), "Loading documents").data || [];
  return { ...s, documents: docs };
}

/** Only active team members pass RLS; revision number, status and milestone status are set by the DB. */
export async function createSubmission(ctx, b) {
  if (ctx.role !== "user") throw forbidden("Only students can create submissions");
  const row = await one(ctx.supabase.from("submissions").insert({
    project_id: b.projectId, milestone_id: b.milestoneId ?? null, submitted_by: ctx.user.id,
    submission_type: b.submissionType, title: b.title, description: b.description ?? null,
  }).select("id"), "Submission");
  auditEvent(ctx, "submission.create", { type: "submission", id: row.id });
  return getSubmission(ctx, row.id);
}

/** Submission history for a (project, milestone, type) chain ordered by revision. */
export async function submissionHistory(ctx, id) {
  const s = await one(ctx.supabase.from("submissions").select("project_id, milestone_id, submission_type").eq("id", id), "Submission");
  let q = ctx.supabase.from("submissions").select(COLS).eq("project_id", s.project_id).eq("submission_type", s.submission_type).order("revision_number", { ascending: false });
  q = s.milestone_id ? q.eq("milestone_id", s.milestone_id) : q.is("milestone_id", null);
  return assertDb(await q, "Loading submission history").data || [];
}

/**
 * Review: supervisor/admin set submission_status (reviewer stamped by trigger). Then, for milestone submissions,
 * the milestone follows (approved/revision_requested/under_review), and optional feedback is recorded by a supervisor.
 * Steps after the first are best-effort and reported in `warnings` (no multi-table RPC exists; see docs).
 */
export async function reviewSubmission(ctx, id, { decision, feedback }) {
  if (ctx.role === "user") throw forbidden("Students cannot review submissions");
  const s = await one(ctx.supabase.from("submissions").select("id, project_id, milestone_id, submission_type, submission_status, submitted_by").eq("id", id), "Submission");
  if (s.submitted_by === ctx.user.id) throw forbidden("You cannot review your own submission");
  if (!(SUBMISSION_TRANSITIONS[s.submission_status] || []).includes(decision)) {
    throw invalidState(`Cannot move a submission from "${s.submission_status}" to "${decision}"`, { allowed: SUBMISSION_TRANSITIONS[s.submission_status] || [] });
  }
  if ((decision === "rejected" || decision === "revision_requested") && !(feedback && feedback.trim())) {
    throw validationFailed([{ field: "feedback", message: "is required when rejecting or requesting a revision" }]);
  }
  // Atomic (migration 034): submission status + milestone status + feedback row in one transaction. Only the assigned
  // supervisor passes the RPC's guard.
  assertDb(await ctx.supabase.rpc("review_submission", { p_submission_id: id, p_decision: decision, p_feedback: feedback?.trim() || null }), "Reviewing submission");
  auditEvent(ctx, `submission.${decision}`, { type: "submission", id });
  const warnings = [];
  return { submission: await getSubmission(ctx, id), warnings };
}

import { one, many } from "./_shared.js";
import { applyPaging } from "../server/pagination.js";
import { assertDb, forbidden, invalidState, validationFailed } from "../server/errors.js";
import { EVALUATION_RUBRIC, EVALUATION_RUBRIC_TOTAL } from "../server/constants.js";
import { auditEvent } from "../server/audit.js";

const COLS = `id, project_id, milestone_id, evaluator_id, evaluation_type, marks_obtained, total_marks, comments,
  evaluation_date, revision_number, is_current, supersedes_id, released_to_students, criteria_scores, created_at,
  evaluator:profiles!evaluations_evaluator_id_fkey(id, full_name)`;

/**
 * Marks come either directly (marksObtained/totalMarks) or from the frontend rubric (`scores`, 6 criteria,
 * maxima 15/20/30/15/10/10 = 100). Rubric totals are computed here; the per-criterion breakdown is persisted in
 * evaluations.criteria_scores (migration 031; the DB enforces that it sums to marks_obtained).
 */
export function resolveMarks(b) {
  if (b.scores !== undefined) {
    const errors = [];
    for (const key of Object.keys(EVALUATION_RUBRIC)) {
      const val = b.scores[key];
      if (val === undefined) errors.push({ field: `scores.${key}`, message: "is required" });
      else if (val < 0 || val > EVALUATION_RUBRIC[key]) errors.push({ field: `scores.${key}`, message: `must be between 0 and ${EVALUATION_RUBRIC[key]}` });
    }
    if (errors.length) throw validationFailed(errors);
    const total = Object.values(b.scores).reduce((a, c) => a + c, 0);
    return { marks_obtained: total, total_marks: EVALUATION_RUBRIC_TOTAL, criteria_scores: { ...b.scores } };
  }
  if (b.marksObtained === undefined || b.totalMarks === undefined) {
    throw validationFailed([{ field: "marksObtained", message: "marksObtained and totalMarks (or scores) are required" }]);
  }
  if (b.marksObtained > b.totalMarks) throw validationFailed([{ field: "marksObtained", message: "must not exceed totalMarks" }]);
  return { marks_obtained: b.marksObtained, total_marks: b.totalMarks };
}

export async function listEvaluations(ctx, f, paging) {
  let q = ctx.supabase.from("evaluations").select(COLS, { count: "exact" }); // RLS hides unreleased marks from students
  if (f.projectId) q = q.eq("project_id", f.projectId);
  if (f.milestoneId) q = q.eq("milestone_id", f.milestoneId);
  if (f.type) q = q.in("evaluation_type", f.type);
  if (!f.history) q = q.eq("is_current", true);
  if (f.released !== null && f.released !== undefined) q = q.eq("released_to_students", f.released);
  return many(applyPaging(q, paging), "Listing evaluations");
}
export const getEvaluation = (ctx, id) => one(ctx.supabase.from("evaluations").select(COLS).eq("id", id), "Evaluation");

export async function createEvaluation(ctx, b) {
  if (ctx.role === "user") throw forbidden("Students cannot create evaluations");
  const row = {
    project_id: b.projectId, milestone_id: b.milestoneId ?? null, evaluator_id: ctx.user.id,
    evaluation_type: b.evaluationType, comments: b.comments ?? null, ...resolveMarks(b),
  };
  if ((row.evaluation_type === "milestone") !== Boolean(row.milestone_id)) {
    throw validationFailed([{ field: "milestoneId", message: "is required for milestone evaluations and not allowed for final evaluations" }]);
  }
  const created = await one(ctx.supabase.from("evaluations").insert(row).select(COLS), "Evaluation");
  auditEvent(ctx, "evaluation.create", { type: "evaluation", id: created.id }, { revision: created.revision_number });
  return created;
}

/** Marks are immutable (DB trigger). "Updating" inserts the next revision; only the original evaluator may do so. */
export async function reviseEvaluation(ctx, id, b) {
  const current = await getEvaluation(ctx, id);
  if (current.evaluator_id !== ctx.user.id) throw forbidden("Only the original evaluator can revise this evaluation");
  if (!current.is_current) throw invalidState("Only the current revision can be revised");
  let marks;
  if (b.scores !== undefined) marks = { scores: b.scores };
  else if (b.marksObtained !== undefined || b.totalMarks !== undefined) {
    marks = { marksObtained: b.marksObtained ?? current.marks_obtained, totalMarks: b.totalMarks ?? current.total_marks };
  } else marks = { marksObtained: current.marks_obtained, totalMarks: current.total_marks };
  return createEvaluation(ctx, {
    projectId: current.project_id, milestoneId: current.milestone_id, evaluationType: current.evaluation_type,
    comments: b.comments !== undefined ? b.comments : current.comments, ...marks,
  });
}

/** One-way release of the CURRENT revision (the only column students' visibility depends on). */
export async function releaseEvaluation(ctx, id) {
  const ev = await getEvaluation(ctx, id);
  if (ctx.role === "user") throw forbidden("Students cannot release evaluations");
  if (!ev.is_current) throw invalidState("Only the current revision can be released");
  if (ev.released_to_students) return ev;
  const upd = assertDb(await ctx.supabase.from("evaluations").update({ released_to_students: true }).eq("id", id).select("id"), "Releasing evaluation");
  if (!upd.data?.length) throw forbidden("You may not release this evaluation");
  auditEvent(ctx, "evaluation.release", { type: "evaluation", id });
  return getEvaluation(ctx, id);
}

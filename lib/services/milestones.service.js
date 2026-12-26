import { one, many, mapFields } from "./_shared.js";
import { applyPaging } from "../server/pagination.js";
import { assertDb, invalidState, forbidden } from "../server/errors.js";
import { MILESTONE_TRANSITIONS } from "../server/constants.js";
import { createSubmission } from "./submissions.service.js";

const COLS = `id, project_id, milestone_title, description, milestone_number, start_date, due_date, completion_date, weight_percentage,
  milestone_status, completion_percentage, created_by, created_at, updated_at`;

export async function listMilestones(ctx, projectId, f, paging) {
  let q = ctx.supabase.from("milestones").select(COLS, { count: "exact" }).eq("project_id", projectId);
  if (f.status) q = q.in("milestone_status", f.status);
  if (f.from) q = q.gte("due_date", f.from);
  if (f.to) q = q.lte("due_date", f.to);
  return many(applyPaging(q, paging), "Listing milestones");
}
export const getMilestone = (ctx, id) => one(ctx.supabase.from("milestones").select(COLS).eq("id", id), "Milestone");

/** Milestone number = next in sequence unless supplied. Only admin / assigned supervisor pass RLS. */
export async function createMilestone(ctx, projectId, b) {
  let number = b.milestoneNumber;
  if (!number) {
    const last = assertDb(await ctx.supabase.from("milestones").select("milestone_number").eq("project_id", projectId)
      .order("milestone_number", { ascending: false }).limit(1), "Numbering milestone").data;
    number = (last?.[0]?.milestone_number || 0) + 1;
  }
  return one(ctx.supabase.from("milestones").insert({
    project_id: projectId, milestone_title: b.title, description: b.description ?? null, milestone_number: number,
    start_date: b.startDate ?? null, due_date: b.dueDate, created_by: ctx.user.id,
    ...(b.weightPercentage !== undefined ? { weight_percentage: b.weightPercentage } : {}),
  }).select(COLS), "Milestone");
}

export async function updateMilestone(ctx, id, b) {
  const fields = mapFields(b, { title: "milestone_title", description: "description", startDate: "start_date", dueDate: "due_date", completionPercentage: "completion_percentage", weightPercentage: "weight_percentage" });
  if (b.status !== undefined) {
    const current = await getMilestone(ctx, id);
    if (b.status !== current.milestone_status) {
      if (!(MILESTONE_TRANSITIONS[current.milestone_status] || []).includes(b.status)) {
        throw invalidState(`Cannot move a milestone from "${current.milestone_status}" to "${b.status}"`, { allowed: MILESTONE_TRANSITIONS[current.milestone_status] || [] });
      }
      fields.milestone_status = b.status;
    }
  }
  if (Object.keys(fields).length === 0) return getMilestone(ctx, id);
  return one(ctx.supabase.from("milestones").update(fields).eq("id", id).select(COLS), "Milestone");
}

export async function deleteMilestone(ctx, id) {
  const res = assertDb(await ctx.supabase.from("milestones").delete().eq("id", id).select("id"), "Deleting milestone");
  if (!res.data?.length) throw forbidden("Milestone not found or you may not delete it");
}

/** Student submission against a milestone = a `milestone` submission; DB trigger moves the milestone to `submitted`. */
export async function submitMilestone(ctx, milestoneId, b) {
  const m = await getMilestone(ctx, milestoneId);
  return createSubmission(ctx, { projectId: m.project_id, milestoneId, submissionType: "milestone", title: b.title, description: b.description });
}

/** Progress for a project's milestones (weights are not stored in the DB: simple completed/total + average %). */
export async function milestoneProgress(ctx, projectId) {
  const rows = assertDb(await ctx.supabase.from("milestones").select("milestone_status, completion_percentage, due_date").eq("project_id", projectId), "Calculating progress").data || [];
  const total = rows.length;
  const done = rows.filter((r) => ["approved", "completed"].includes(r.milestone_status)).length;
  const avg = total ? rows.reduce((s, r) => s + Number(r.completion_percentage || 0), 0) / total : 0;
  return { total, completed: done, overdue: rows.filter((r) => r.milestone_status === "overdue").length, averageCompletion: Math.round(avg * 100) / 100 };
}

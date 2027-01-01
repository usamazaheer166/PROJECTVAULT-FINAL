/**
 * Project lifecycle. All transitions rely on the database guard triggers (migration 020) as the final authority;
 * this layer adds role/ownership pre-checks, friendly errors and the two-step review protocol.
 */
import { randomUUID } from "node:crypto";
import { one, many, mapFields } from "./_shared.js";
import { applyPaging } from "../server/pagination.js";
import { sanitizeSearch } from "../server/validation.js";
import { assertDb, notFound, forbidden, invalidState, conflict, ApiError } from "../server/errors.js";
import { auditEvent } from "../server/audit.js";

const LIST_COLS = `id, project_title, project_code, category, project_status, proposal_status, proposal_revision, priority,
  team_id, department_id, academic_session_id, assigned_supervisor_id, start_date, expected_completion_date, actual_completion_date, created_at, updated_at,
  team:teams(id, team_name, team_code), supervisor:profiles!projects_assigned_supervisor_id_fkey(id, full_name, email),
  department:departments(id, department_name, department_code), session:academic_sessions(id, session_name)`;
const DETAIL_COLS = `${LIST_COLS}, abstract, description, created_by`;

export const SORTABLE = ["created_at", "updated_at", "project_title", "project_status", "expected_completion_date"];

export async function listProjects(ctx, f, paging) {
  let q = ctx.supabase.from("projects").select(LIST_COLS, { count: "exact" }); // RLS decides visibility
  if (f.scope === "assigned") q = q.eq("assigned_supervisor_id", ctx.user.id);
  if (f.status) q = q.in("project_status", f.status);
  if (f.proposalStatus) q = q.in("proposal_status", f.proposalStatus);
  if (f.departmentId) q = q.eq("department_id", f.departmentId);
  if (f.sessionId) q = q.eq("academic_session_id", f.sessionId);
  if (f.supervisorId) q = q.eq("assigned_supervisor_id", f.supervisorId);
  if (f.teamId) q = q.eq("team_id", f.teamId);
  if (f.from) q = q.gte("created_at", f.from);
  if (f.to) q = q.lte("created_at", `${f.to}T23:59:59.999Z`);
  const s = sanitizeSearch(f.search);
  if (s) q = q.or(`project_title.ilike.%${s}%,project_code.ilike.%${s}%,category.ilike.%${s}%`);
  return many(applyPaging(q, paging), "Listing projects");
}

export const getProject = (ctx, id) => one(ctx.supabase.from("projects").select(DETAIL_COLS).eq("id", id), "Project");

/** Draft creation. Department & session are derived from the team (composite FK guarantees consistency). */
export async function createProject(ctx, b) {
  const team = await one(ctx.supabase.from("teams").select("id, department_id, academic_session_id").eq("id", b.teamId), "Team");
  const id = randomUUID();
  const row = {
    id,
    project_title: b.title, abstract: b.abstract ?? null, description: b.description ?? null, category: b.category ?? null,
    team_id: team.id, department_id: team.department_id, academic_session_id: team.academic_session_id,
    created_by: ctx.user.id, // never taken from the client
  };
  // Insert without .select() (RETURNING) because projects_select calls STABLE private.can_read_project(id),
  // whose pre-statement snapshot cannot see the newly inserted row inside INSERT ... RETURNING.
  assertDb(await ctx.supabase.from("projects").insert(row), "Creating project");
  return getProject(ctx, id);
}

export async function updateProject(ctx, id, b) {
  const fields = mapFields(b, {
    title: "project_title", abstract: "abstract", description: "description", category: "category",
    priority: "priority", startDate: "start_date", expectedCompletionDate: "expected_completion_date",
  });
  await one(ctx.supabase.from("projects").update(fields).eq("id", id).select("id"), "Project");
  return getProject(ctx, id);
}

export async function deleteProject(ctx, id) {
  const res = assertDb(await ctx.supabase.from("projects").delete().eq("id", id).select("id"), "Deleting project");
  if (!res.data?.length) throw notFound("Project");
}

/** Leader/admin submit (draft|revision_requested → submitted). DB snapshots a proposal_revisions row. */
export async function submitProject(ctx, id) {
  const project = await getProject(ctx, id);
  if (!["draft", "revision_requested"].includes(project.proposal_status)) {
    throw invalidState(`A proposal in status "${project.proposal_status}" cannot be submitted`);
  }
  if (!project.abstract || !project.description) {
    throw invalidState("Abstract and description are required before submitting a proposal", [{ field: "abstract/description", message: "required" }]);
  }
  await one(ctx.supabase.from("projects").update({ proposal_status: "submitted" }).eq("id", id).select("id"), "Project");
  auditEvent(ctx, "project.submit", { type: "project", id });
  return getProject(ctx, id);
}

const DECISION_MAP = { approve: "approved", reject: "rejected", request_revision: "revision_requested", start_review: "under_review" };
export const REVIEW_DECISIONS = Object.keys(DECISION_MAP);

/**
 * Atomic via the review_proposal RPC (migration 034): the proposal_reviews row and projects.proposal_status change in one
 * transaction, under the caller's RLS. The pre-checks below only give clearer errors; the database remains authoritative.
 */
export async function reviewProject(ctx, id, decision, comments) {
  const status = DECISION_MAP[decision];
  const project = await getProject(ctx, id);
  if (!["submitted", "under_review"].includes(project.proposal_status)) {
    throw invalidState(`Proposal is "${project.proposal_status}" and cannot be reviewed`);
  }
  if (ctx.role === "worker" && project.assigned_supervisor_id !== ctx.user.id) {
    throw forbidden("Only the assigned supervisor can review this proposal");
  }
  if (status === "under_review" && project.proposal_status === "under_review") {
    throw invalidState("Proposal is already under review");
  }
  if ((status === "rejected" || status === "revision_requested") && !(comments && comments.trim())) {
    throw new ApiError(422, "VALIDATION_FAILED", "Request validation failed", [{ field: "comments", message: "is required for this decision" }]);
  }
  assertDb(await ctx.supabase.rpc("review_proposal", { p_project_id: id, p_decision: status, p_comments: comments?.trim() || null }), "Recording review");
  auditEvent(ctx, `proposal.${status}`, { type: "project", id }, { revision: project.proposal_revision });
  return getProject(ctx, id);
}

/** Phase-2 status changes (in_progress | under_review | completed | cancelled). Others are DB-derived. */
export async function setProjectStatus(ctx, id, status) {
  await one(ctx.supabase.from("projects").update({ project_status: status }).eq("id", id).select("id"), "Project");
  auditEvent(ctx, "project.status", { type: "project", id }, { status });
  return getProject(ctx, id);
}

/** Proposal revision history + every review decision (newest first). */
export async function getProposalHistory(ctx, id) {
  await getProject(ctx, id);
  const [revs, reviews] = await Promise.all([
    ctx.supabase.from("proposal_revisions").select("id, revision_number, project_title, abstract, description, category, created_at, submitted_by").eq("project_id", id).order("revision_number", { ascending: false }),
    ctx.supabase.from("proposal_reviews").select("id, revision_number, review_status, comments, reviewed_at, reviewer:profiles!proposal_reviews_reviewer_id_fkey(id, full_name)").eq("project_id", id).order("reviewed_at", { ascending: false }),
  ]);
  return { revisions: assertDb(revs, "Loading revisions").data || [], reviews: assertDb(reviews, "Loading reviews").data || [] };
}

export async function getFinalMarks(ctx, id) {
  await getProject(ctx, id);
  const res = assertDb(await ctx.supabase.from("v_project_final_marks").select("*").eq("project_id", id).maybeSingle(), "Loading final marks");
  return res.data; // null when no visible current final evaluation (students: only after release)
}

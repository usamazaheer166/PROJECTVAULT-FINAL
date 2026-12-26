import { one, many } from "./_shared.js";
import { applyPaging } from "../server/pagination.js";
import { sanitizeSearch } from "../server/validation.js";
import { assertDb, notFound, conflict, forbidden, ApiError, invalidState } from "../server/errors.js";

const TEAM_COLS = `id, team_name, team_code, status, department_id, academic_session_id, created_by, created_at, updated_at,
  department:departments(id, department_name, department_code), session:academic_sessions(id, session_name)`;
const MEMBER_COLS = `id, team_id, student_id, member_role, status, joined_at, left_at,
  student:profiles!team_members_student_id_fkey(id, full_name, email, registration_number)`;

/** Optional cap. The database defines NO team-size limit, so none is enforced unless TEAM_MAX_MEMBERS is set. */
export function teamMaxMembers() {
  const n = Number(process.env.TEAM_MAX_MEMBERS);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export async function listTeams(ctx, f, paging) {
  let q = ctx.supabase.from("teams").select(TEAM_COLS, { count: "exact" });
  if (f.status) q = q.in("status", f.status);
  if (f.departmentId) q = q.eq("department_id", f.departmentId);
  if (f.sessionId) q = q.eq("academic_session_id", f.sessionId);
  const s = sanitizeSearch(f.search);
  if (s) q = q.or(`team_name.ilike.%${s}%,team_code.ilike.%${s}%`);
  return many(applyPaging(q, paging), "Listing teams");
}

export async function getTeam(ctx, id) {
  const team = await one(ctx.supabase.from("teams").select(TEAM_COLS).eq("id", id), "Team");
  const members = await listMembers(ctx, id, { activeOnly: true });
  return { ...team, members };
}

export async function listMembers(ctx, teamId, { activeOnly = false } = {}) {
  let q = ctx.supabase.from("team_members").select(MEMBER_COLS).eq("team_id", teamId).order("joined_at", { ascending: true });
  if (activeOnly) q = q.eq("status", "active");
  return assertDb(await q, "Listing team members").data || [];
}

/**
 * Atomic via the create_team RPC (migration 034): the team (current academic session, caller's department) and the
 * caller's leader membership are inserted in one transaction, under the caller's RLS. `academicSessionId` is accepted for
 * backwards compatibility but ignored: the RPC always uses the current session.
 */
export async function createTeam(ctx, { teamName }) {
  if (!ctx.profile.department_id) throw invalidState("Your profile has no department; ask an administrator to set it before creating a team");
  const team = assertDb(await ctx.supabase.rpc("create_team", { p_team_name: teamName }), "Creating team").data;
  return getTeam(ctx, team.id);
}

export async function claimLeadership(ctx, teamId) {
  assertDb(await ctx.supabase.from("team_members").insert({ team_id: teamId, student_id: ctx.user.id, member_role: "leader" }), "Claiming leadership");
  return getTeam(ctx, teamId);
}

export const updateTeam = async (ctx, id, { teamName }) => {
  await one(ctx.supabase.from("teams").update({ team_name: teamName }).eq("id", id).select("id"), "Team");
  return getTeam(ctx, id);
};

/**
 * Add a member by e-mail (find_student_by_email RPC), registration number (find_student_by_registration RPC) or, for
 * admins only, studentId. Not-found, inactive, other-department and "yourself" all produce the SAME response so the
 * lookup cannot be used to discover which e-mails or registration numbers exist.
 */
export async function addMember(ctx, teamId, { email, registrationNumber, studentId }) {
  await one(ctx.supabase.from("teams").select("id").eq("id", teamId), "Team");
  let sid = studentId;
  if (!sid) {
    const found = email
      ? assertDb(await ctx.supabase.rpc("find_student_by_email", { p_email: email }), "Looking up student").data
      : assertDb(await ctx.supabase.rpc("find_student_by_registration", { p_registration_number: registrationNumber }), "Looking up student").data;
    if (!found?.length) throw new ApiError(404, "STUDENT_NOT_ELIGIBLE", "No eligible student was found for that lookup");
    sid = found[0].id;
  }
  const max = teamMaxMembers();
  if (max) {
    const active = (await listMembers(ctx, teamId, { activeOnly: true })).length;
    if (active >= max) throw conflict(`This team already has the maximum of ${max} members`, "TEAM_FULL");
  }
  const prior = assertDb(await ctx.supabase.from("team_members").select("id, status").eq("team_id", teamId).eq("student_id", sid).maybeSingle(), "Checking membership").data;
  if (prior?.status === "active") throw conflict("This student is already an active member", "ALREADY_MEMBER");
  if (prior) {
    // DB rule: a `left` member is re-invited by re-activating the row; `removed` members need admin.
    if (prior.status === "removed" && ctx.role !== "admin") throw forbidden("A removed member can only be re-added by an administrator");
    assertDb(await ctx.supabase.from("team_members").update({ status: "active" }).eq("id", prior.id), "Re-activating member");
  } else {
    assertDb(await ctx.supabase.from("team_members").insert({ team_id: teamId, student_id: sid, member_role: "member" }), "Adding member");
  }
  return listMembers(ctx, teamId, { activeOnly: true });
}

/** Soft removal (history preserved). Leader/admin → `removed`; the member themself → `left`. */
export async function removeMember(ctx, teamId, userId) {
  const status = userId === ctx.user.id && ctx.role !== "admin" ? "left" : "removed";
  const row = await one(ctx.supabase.from("team_members").select("id, member_role, status").eq("team_id", teamId).eq("student_id", userId), "Team member");
  if (row.status !== "active") throw conflict("This member is not active", "NOT_ACTIVE");
  if (row.member_role === "leader") throw conflict("A team leader cannot be removed; transfer leadership first", "LEADER_REMOVAL");
  await one(ctx.supabase.from("team_members").update({ status }).eq("id", row.id).select("id"), "Team member");
}

export async function transferLeadership(ctx, teamId, newLeaderId) {
  assertDb(await ctx.supabase.rpc("transfer_team_leadership", { p_team_id: teamId, p_new_leader: newLeaderId }), "Transferring leadership");
  return getTeam(ctx, teamId);
}

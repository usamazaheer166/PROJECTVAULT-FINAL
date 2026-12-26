import { v } from "../server/validation.js";
import { TEAM_STATUSES, ASSIGNMENT_STATUSES } from "../server/constants.js";
import { enumParam, uuidParam, search } from "./common.validation.js";
import { validationFailed } from "../server/errors.js";

export const TEAM_PAGING = { sortable: ["created_at", "team_name"], defaultSort: "created_at", defaultDir: "desc" };
export const teamFilters = (sp) => ({ status: enumParam(sp, "status", TEAM_STATUSES), departmentId: uuidParam(sp, "departmentId"), sessionId: uuidParam(sp, "sessionId"), search: search(sp) });
export const createTeamBody = { teamName: v.string({ min: 3, max: 100 }), academicSessionId: v.uuid().optional() };
export const updateTeamBody = { teamName: v.string({ min: 3, max: 100 }) };
export const addMemberBody = { email: v.string({ min: 5, max: 320 }).optional(), registrationNumber: v.string({ min: 1, max: 50 }).optional(), studentId: v.uuid().optional() };
export function checkAddMember(b, ctx) {
  if (!b.email && !b.registrationNumber && !b.studentId) throw validationFailed([{ field: "email", message: "email, registrationNumber or studentId is required" }]);
  if (b.studentId && ctx.role !== "admin") throw validationFailed([{ field: "studentId", message: "only administrators may add by studentId; use email" }]);
  return b;
}
export const transferBody = { newLeaderId: v.uuid() };

export const ASSIGNMENT_PAGING = { sortable: ["assigned_at", "ended_at"], defaultSort: "assigned_at", defaultDir: "desc" };
export const assignmentFilters = (sp) => ({ status: enumParam(sp, "status", ASSIGNMENT_STATUSES), projectId: uuidParam(sp, "projectId"), supervisorId: uuidParam(sp, "supervisorId") });
export const assignBody = { projectId: v.uuid(), supervisorId: v.uuid() };
export const patchAssignmentBody = { status: v.oneOf(["completed", "revoked"]).optional(), supervisorId: v.uuid().optional() };

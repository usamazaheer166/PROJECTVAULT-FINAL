import { v, requireUuid } from "../server/validation.js";
import { PROJECT_STATUSES, PROPOSAL_STATUSES, PRIORITIES, DIRECT_PROJECT_STATUSES } from "../server/constants.js";
import { enumParam, uuidParam, dateParam, search } from "./common.validation.js";
import { validationFailed } from "../server/errors.js";
import { REVIEW_DECISIONS } from "../services/projects.service.js";

export const PROJECT_PAGING = { sortable: ["created_at", "updated_at", "project_title", "project_status", "expected_completion_date"], defaultSort: "created_at", defaultDir: "desc" };
export function projectFilters(sp) {
  const scope = sp.get("scope");
  if (scope && !["all", "assigned"].includes(scope)) throw validationFailed([{ field: "scope", message: "must be all or assigned" }]);
  return {
    scope, status: enumParam(sp, "status", PROJECT_STATUSES), proposalStatus: enumParam(sp, "proposalStatus", PROPOSAL_STATUSES),
    departmentId: uuidParam(sp, "departmentId"), sessionId: uuidParam(sp, "sessionId"), supervisorId: uuidParam(sp, "supervisorId"),
    teamId: uuidParam(sp, "teamId"), from: dateParam(sp, "from"), to: dateParam(sp, "to"), search: search(sp),
  };
}
// Lengths mirror the frontend proposal form (title >=10, abstract 50-600, description >=80); DB bounds are looser.
export const createProjectBody = {
  title: v.string({ min: 10, max: 250 }), teamId: v.uuid(),
  abstract: v.string({ min: 50, max: 600 }).optional(), description: v.string({ min: 80, max: 20000 }).optional(),
  category: v.string({ min: 2, max: 100 }).nullable().optional(),
};
export const updateProjectBody = {
  title: v.string({ min: 10, max: 250 }).optional(), abstract: v.string({ min: 50, max: 600 }).optional(),
  description: v.string({ min: 80, max: 20000 }).optional(), category: v.string({ min: 2, max: 100 }).nullable().optional(),
  priority: v.oneOf(PRIORITIES).optional(), startDate: v.date().nullable().optional(), expectedCompletionDate: v.date().nullable().optional(),
};
export const reviewBody = {
  decision: v.oneOf([...REVIEW_DECISIONS, "changes"]), comments: v.string({ min: 10, max: 5000 }).optional(),
};
export const commentBody = { comments: v.string({ min: 10, max: 5000 }).optional() };
export const statusBody = { status: v.oneOf(DIRECT_PROJECT_STATUSES) };
export { requireUuid };

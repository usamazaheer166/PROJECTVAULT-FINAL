import { v } from "../server/validation.js";
import { ROLE_VALUES, ACCOUNT_STATUSES } from "../server/constants.js";
import { enumParam, uuidParam, search } from "./common.validation.js";

export const USER_PAGING = { sortable: ["created_at", "full_name", "email", "role"], defaultSort: "created_at", defaultDir: "desc" };
export const userFilters = (sp) => ({
  role: enumParam(sp, "role", ROLE_VALUES), status: enumParam(sp, "status", ACCOUNT_STATUSES),
  departmentId: uuidParam(sp, "departmentId"), search: search(sp),
});
export const updateMeBody = {
  fullName: v.string({ min: 3, max: 120 }).optional(),
  phone: v.string({ max: 30, pattern: /^[0-9+()\-\s]*$/ }).nullable().optional(),
  avatarUrl: v.string({ max: 500, pattern: /^https:\/\/\S+$/, patternMessage: "must be an https URL" }).nullable().optional(),
};
export const adminUpdateUserBody = {
  role: v.oneOf(ROLE_VALUES).optional(),
  accountStatus: v.oneOf(ACCOUNT_STATUSES).optional(),
  departmentId: v.uuid().nullable().optional(),
  registrationNumber: v.string({ min: 1, max: 50 }).nullable().optional(),
  // supervisor profile fields (migration 030, admin only). expertise: comma-separated, max 20 items.
  designation: v.string({ min: 1, max: 100 }).nullable().optional(),
  expertise: v.string({ max: 800 }).optional(),
  supervisionCapacity: v.int({ min: 0, max: 50 }).nullable().optional(),
};

// Reference data
import { DEPARTMENT_STATUSES, SESSION_STATUSES } from "../server/constants.js";
export const DEPT_PAGING = { sortable: ["department_name", "department_code", "created_at"], defaultSort: "department_name", defaultDir: "asc" };
export const SESSION_PAGING = { sortable: ["start_date", "session_name", "created_at"], defaultSort: "start_date", defaultDir: "desc" };
export const deptFilters = (sp) => ({ status: enumParam(sp, "status", DEPARTMENT_STATUSES), search: search(sp) });
export const sessionFilters = (sp) => ({ status: enumParam(sp, "status", SESSION_STATUSES) });
export const createDepartmentBody = {
  departmentName: v.string({ min: 2, max: 150 }), departmentCode: v.string({ min: 2, max: 20, pattern: /^[A-Za-z0-9_-]+$/ }),
  description: v.string({ max: 1000 }).nullable().optional(), status: v.oneOf(DEPARTMENT_STATUSES).optional(),
};
export const updateDepartmentBody = Object.fromEntries(Object.entries(createDepartmentBody).map(([k, r]) => [k, r.optional ? r.optional() : r]));
export const createSessionBody = {
  sessionName: v.string({ min: 2, max: 100 }), startDate: v.date(), endDate: v.date(), status: v.oneOf(SESSION_STATUSES).optional(),
};
export const updateSessionBody = Object.fromEntries(Object.entries(createSessionBody).map(([k, r]) => [k, r.optional()]));

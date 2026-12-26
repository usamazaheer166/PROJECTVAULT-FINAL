// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../lib/server/route.js";
import { ok, created } from "../../../lib/server/responses.js";
import { parsePagination, pageMeta } from "../../../lib/server/pagination.js";
import * as svc from "../../../lib/services/reference.service.js";
import { DEPT_PAGING, deptFilters, createDepartmentBody } from "../../../lib/validations/users.validation.js";

export const GET = route({}, async ({ ctx, query }) => {
  const paging = parsePagination(query, DEPT_PAGING);
  const { rows, total } = await svc.listDepartments(ctx, deptFilters(query), paging);
  return ok(rows, "Departments retrieved", pageMeta(paging, total));
});
export const POST = route({ roles: ["admin"], body: createDepartmentBody }, async ({ ctx, body }) =>
  created(await svc.createDepartment(ctx, body), "Department created"));

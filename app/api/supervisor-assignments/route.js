// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../lib/server/route.js";
import { ok, created } from "../../../lib/server/responses.js";
import { parsePagination, pageMeta } from "../../../lib/server/pagination.js";
import * as svc from "../../../lib/services/assignments.service.js";
import * as tv from "../../../lib/validations/teams.validation.js";

export const GET = route({}, async ({ ctx, query }) => {
  const paging = parsePagination(query, tv.ASSIGNMENT_PAGING);
  const { rows, total } = await svc.listAssignments(ctx, tv.assignmentFilters(query), paging);
  return ok(rows, "Assignments retrieved", pageMeta(paging, total));
});
export const POST = route({ roles: ["admin"], rateLimit: "sensitive", body: tv.assignBody }, async ({ ctx, body }) =>
  created(await svc.assign(ctx, body.projectId, body.supervisorId), "Supervisor assigned"));

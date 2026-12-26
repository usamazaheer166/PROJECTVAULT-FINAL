// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../lib/server/route.js";
import { ok, created } from "../../../lib/server/responses.js";
import { parsePagination, pageMeta } from "../../../lib/server/pagination.js";
import * as svc from "../../../lib/services/projects.service.js";
import * as pv from "../../../lib/validations/projects.validation.js";

export const GET = route({}, async ({ ctx, query }) => {
  const paging = parsePagination(query, pv.PROJECT_PAGING);
  const { rows, total } = await svc.listProjects(ctx, pv.projectFilters(query), paging);
  return ok(rows, "Projects retrieved", pageMeta(paging, total));
});
export const POST = route({ roles: ["user", "admin"], body: pv.createProjectBody }, async ({ ctx, body }) =>
  created(await svc.createProject(ctx, body), "Project draft created"));

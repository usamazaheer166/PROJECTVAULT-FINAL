// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../../../lib/server/route.js";
import { ok, created } from "../../../../../lib/server/responses.js";
import { parsePagination, pageMeta } from "../../../../../lib/server/pagination.js";
import * as svc from "../../../../../lib/services/milestones.service.js";
import * as wv from "../../../../../lib/validations/work.validation.js";

export const GET = route({}, async ({ ctx, params, query }) => {
  const paging = parsePagination(query, wv.MILESTONE_PAGING);
  const { rows, total } = await svc.listMilestones(ctx, params.id, wv.milestoneFilters(query), paging);
  return ok(rows, "Milestones retrieved", pageMeta(paging, total));
});
export const POST = route({ roles: ["worker", "admin"], body: wv.createMilestoneBody }, async ({ ctx, params, body }) =>
  created(await svc.createMilestone(ctx, params.id, body), "Milestone created"));

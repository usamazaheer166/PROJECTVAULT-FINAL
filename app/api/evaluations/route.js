// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../lib/server/route.js";
import { ok, created } from "../../../lib/server/responses.js";
import { parsePagination, pageMeta } from "../../../lib/server/pagination.js";
import * as svc from "../../../lib/services/evaluations.service.js";
import * as wv from "../../../lib/validations/work.validation.js";

export const GET = route({}, async ({ ctx, query }) => {
  const paging = parsePagination(query, wv.EVALUATION_PAGING);
  const { rows, total } = await svc.listEvaluations(ctx, wv.evaluationFilters(query), paging);
  return ok(rows, "Evaluations retrieved", pageMeta(paging, total));
});
export const POST = route({ roles: ["worker", "admin"], rateLimit: "sensitive", body: wv.createEvaluationBody }, async ({ ctx, body }) =>
  created(await svc.createEvaluation(ctx, body), "Evaluation created"));

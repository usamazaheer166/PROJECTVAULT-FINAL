// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../lib/server/route.js";
import { ok, created } from "../../../lib/server/responses.js";
import { parsePagination, pageMeta } from "../../../lib/server/pagination.js";
import * as svc from "../../../lib/services/feedback.service.js";
import * as wv from "../../../lib/validations/work.validation.js";

export const GET = route({}, async ({ ctx, query }) => {
  const paging = parsePagination(query, wv.FEEDBACK_PAGING);
  const { rows, total } = await svc.listFeedback(ctx, wv.feedbackFilters(query), paging);
  return ok(rows, "Feedback retrieved", pageMeta(paging, total));
});
export const POST = route({ roles: ["worker"], body: wv.createFeedbackBody }, async ({ ctx, body }) =>
  created(await svc.createFeedback(ctx, body), "Feedback created"));

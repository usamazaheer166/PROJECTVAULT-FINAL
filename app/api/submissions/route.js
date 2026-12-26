// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../lib/server/route.js";
import { ok, created } from "../../../lib/server/responses.js";
import { parsePagination, pageMeta } from "../../../lib/server/pagination.js";
import * as svc from "../../../lib/services/submissions.service.js";
import * as wv from "../../../lib/validations/work.validation.js";

export const GET = route({}, async ({ ctx, query }) => {
  const paging = parsePagination(query, wv.SUBMISSION_PAGING);
  const { rows, total } = await svc.listSubmissions(ctx, wv.submissionFilters(query), paging);
  return ok(rows, "Submissions retrieved", pageMeta(paging, total));
});
export const POST = route({ roles: ["user"], body: wv.createSubmissionBody }, async ({ ctx, body }) =>
  created(await svc.createSubmission(ctx, body), "Submission created"));

// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../../../lib/server/route.js";
import { ok } from "../../../../../lib/server/responses.js";
import * as svc from "../../../../../lib/services/submissions.service.js";
import * as wv from "../../../../../lib/validations/work.validation.js";

const review = (ctx, id, decision, feedback) => svc.reviewSubmission(ctx, id, { decision: decision === "accepted" ? "approved" : decision, feedback });


export const POST = route({ roles: ["worker", "admin"], rateLimit: "sensitive", body: wv.revisionBody }, async ({ ctx, params, body }) => {
  const r = await review(ctx, params.id, "revision_requested", body.feedback);
  return ok(r.submission, "Revision requested", { warnings: r.warnings });
});

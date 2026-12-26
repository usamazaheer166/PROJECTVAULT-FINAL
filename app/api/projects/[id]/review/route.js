// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../../../lib/server/route.js";
import { ok } from "../../../../../lib/server/responses.js";
import * as svc from "../../../../../lib/services/projects.service.js";
import * as pv from "../../../../../lib/validations/projects.validation.js";

export const POST = route({ roles: ["worker", "admin"], rateLimit: "sensitive", body: pv.reviewBody }, async ({ ctx, params, body }) => {
  const decision = body.decision === "changes" ? "request_revision" : body.decision;
  return ok(await svc.reviewProject(ctx, params.id, decision, body.comments), "Review recorded");
});

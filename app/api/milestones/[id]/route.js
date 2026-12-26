// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../../lib/server/route.js";
import { ok, noContent } from "../../../../lib/server/responses.js";
import * as svc from "../../../../lib/services/milestones.service.js";
import * as wv from "../../../../lib/validations/work.validation.js";

export const GET = route({}, async ({ ctx, params }) => ok(await svc.getMilestone(ctx, params.id), "Milestone retrieved"));
export const PATCH = route({ roles: ["worker", "admin"], body: wv.updateMilestoneBody, bodyOptions: { requireAtLeastOne: true } }, async ({ ctx, params, body }) =>
  ok(await svc.updateMilestone(ctx, params.id, body), "Milestone updated"));
export const DELETE = route({ roles: ["worker", "admin"], rateLimit: "sensitive" }, async ({ ctx, params }) => {
  await svc.deleteMilestone(ctx, params.id);
  return noContent();
});

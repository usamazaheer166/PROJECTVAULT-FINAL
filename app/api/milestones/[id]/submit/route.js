// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../../../lib/server/route.js";
import { created } from "../../../../../lib/server/responses.js";
import * as svc from "../../../../../lib/services/milestones.service.js";
import * as wv from "../../../../../lib/validations/work.validation.js";

export const POST = route({ roles: ["user"], body: wv.submitMilestoneBody }, async ({ ctx, params, body }) =>
  created(await svc.submitMilestone(ctx, params.id, body), "Milestone submitted"));

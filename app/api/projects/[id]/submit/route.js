// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../../../lib/server/route.js";
import { ok } from "../../../../../lib/server/responses.js";
import * as svc from "../../../../../lib/services/projects.service.js";

export const POST = route({ roles: ["user", "admin"], rateLimit: "sensitive" }, async ({ ctx, params }) =>
  ok(await svc.submitProject(ctx, params.id), "Proposal submitted for review"));

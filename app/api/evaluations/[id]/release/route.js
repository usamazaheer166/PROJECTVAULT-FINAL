// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../../../lib/server/route.js";
import { ok } from "../../../../../lib/server/responses.js";
import * as svc from "../../../../../lib/services/evaluations.service.js";

export const POST = route({ roles: ["worker", "admin"], rateLimit: "sensitive" }, async ({ ctx, params }) =>
  ok(await svc.releaseEvaluation(ctx, params.id), "Evaluation released to students"));

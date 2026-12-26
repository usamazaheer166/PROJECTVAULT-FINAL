// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../../../lib/server/route.js";
import { ok } from "../../../../../lib/server/responses.js";
import * as svc from "../../../../../lib/services/teams.service.js";
import * as tv from "../../../../../lib/validations/teams.validation.js";

export const POST = route({ roles: ["user", "admin"], rateLimit: "sensitive", body: tv.transferBody }, async ({ ctx, params, body }) =>
  ok(await svc.transferLeadership(ctx, params.id, body.newLeaderId), "Leadership transferred"));

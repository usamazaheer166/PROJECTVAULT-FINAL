// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../../lib/server/route.js";
import { ok } from "../../../../lib/server/responses.js";
import * as svc from "../../../../lib/services/reference.service.js";
import { updateSessionBody } from "../../../../lib/validations/users.validation.js";

export const PATCH = route({ roles: ["admin"], body: updateSessionBody, bodyOptions: { requireAtLeastOne: true } }, async ({ ctx, params, body }) =>
  ok(await svc.updateSession(ctx, params.id, body), "Academic session updated"));

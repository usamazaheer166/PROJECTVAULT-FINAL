// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../../lib/server/route.js";
import { ok, noContent } from "../../../../lib/server/responses.js";
import * as svc from "../../../../lib/services/assignments.service.js";
import * as tv from "../../../../lib/validations/teams.validation.js";
import { validationFailed } from "../../../../lib/server/errors.js";

export const GET = route({}, async ({ ctx, params }) => ok(await svc.getAssignment(ctx, params.id), "Assignment retrieved"));
export const PATCH = route({ roles: ["admin"], rateLimit: "sensitive", body: tv.patchAssignmentBody, bodyOptions: { requireAtLeastOne: true } }, async ({ ctx, params, body }) => {
  if ((body.status === undefined) === (body.supervisorId === undefined)) {
    throw validationFailed([{ field: "status", message: "provide exactly one of status or supervisorId" }]);
  }
  if (body.supervisorId) {
    const current = await svc.getAssignment(ctx, params.id);
    return ok(await svc.assign(ctx, current.project_id, body.supervisorId), "Supervisor reassigned");
  }
  return ok(await svc.closeAssignment(ctx, params.id, body.status), "Assignment updated");
});
export const DELETE = route({ roles: ["admin"], rateLimit: "sensitive" }, async ({ ctx, params }) => {
  await svc.closeAssignment(ctx, params.id, "revoked");
  return noContent();
});

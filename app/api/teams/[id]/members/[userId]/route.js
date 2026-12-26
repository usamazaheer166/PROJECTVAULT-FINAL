// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../../../../lib/server/route.js";
import { noContent } from "../../../../../../lib/server/responses.js";
import * as svc from "../../../../../../lib/services/teams.service.js";

export const DELETE = route({ roles: ["user", "admin"], rateLimit: "sensitive" }, async ({ ctx, params }) => {
  await svc.removeMember(ctx, params.id, params.userId);
  return noContent();
});

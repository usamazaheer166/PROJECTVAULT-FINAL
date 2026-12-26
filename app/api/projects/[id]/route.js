// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../../lib/server/route.js";
import { ok, noContent } from "../../../../lib/server/responses.js";
import * as svc from "../../../../lib/services/projects.service.js";
import * as pv from "../../../../lib/validations/projects.validation.js";

export const GET = route({}, async ({ ctx, params }) => ok(await svc.getProject(ctx, params.id), "Project retrieved"));
export const PATCH = route({ body: pv.updateProjectBody, bodyOptions: { requireAtLeastOne: true } }, async ({ ctx, params, body }) =>
  ok(await svc.updateProject(ctx, params.id, body), "Project updated"));
export const DELETE = route({ roles: ["user", "admin"], rateLimit: "sensitive" }, async ({ ctx, params }) => {
  await svc.deleteProject(ctx, params.id);
  return noContent();
});

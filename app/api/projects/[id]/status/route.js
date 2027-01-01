// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../../../lib/server/route.js";
import { ok } from "../../../../../lib/server/responses.js";
import * as svc from "../../../../../lib/services/projects.service.js";
import * as pv from "../../../../../lib/validations/projects.validation.js";

const handleStatus = route({ roles: ["worker", "admin"], rateLimit: "sensitive", body: pv.statusBody }, async ({ ctx, params, body }) =>
  ok(await svc.setProjectStatus(ctx, params.id, body.status), "Project status updated"));

export const POST = handleStatus;
export const PATCH = handleStatus;

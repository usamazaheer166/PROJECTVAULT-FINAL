// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../../lib/server/route.js";
import { ok } from "../../../../lib/server/responses.js";
import * as svc from "../../../../lib/services/users.service.js";
import { adminUpdateUserBody } from "../../../../lib/validations/users.validation.js";

export const GET = route({}, async ({ ctx, params }) => ok(await svc.getUser(ctx, params.id), "User retrieved"));
export const PATCH = route({ roles: ["admin"], rateLimit: "sensitive", body: adminUpdateUserBody, bodyOptions: { requireAtLeastOne: true } },
  async ({ ctx, params, body }) => ok(await svc.adminUpdateUser(ctx, params.id, body), "User updated"));

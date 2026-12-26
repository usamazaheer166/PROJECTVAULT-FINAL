// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../../lib/server/route.js";
import { ok } from "../../../../lib/server/responses.js";
import { mapFields } from "../../../../lib/services/_shared.js";
import * as svc from "../../../../lib/services/users.service.js";
import { updateMeBody } from "../../../../lib/validations/users.validation.js";

export const GET = route({}, async ({ ctx }) => ok(await svc.getMe(ctx), "Profile retrieved"));
export const PATCH = route({ body: updateMeBody, bodyOptions: { requireAtLeastOne: true } }, async ({ ctx, body }) =>
  ok(await svc.updateMe(ctx, mapFields(body, { fullName: "full_name", phone: "phone", avatarUrl: "avatar_url" })), "Profile updated"));

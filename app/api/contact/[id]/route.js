import { route } from "../../../../lib/server/route.js";
import { ok } from "../../../../lib/server/responses.js";
import * as svc from "../../../../lib/services/contact.service.js";
import { v } from "../../../../lib/server/validation.js";

export const PATCH = route({ roles: ["admin"], rateLimit: "sensitive", body: { status: v.oneOf(["new", "read", "archived"]) } },
  async ({ ctx, params, body }) => ok(await svc.setContactStatus(ctx, params.id, body.status), "Message updated"));

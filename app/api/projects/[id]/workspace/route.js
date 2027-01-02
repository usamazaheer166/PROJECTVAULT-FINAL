import { route } from "../../../../../lib/server/route.js";
import { ok } from "../../../../../lib/server/responses.js";
import * as svc from "../../../../../lib/services/collaboration.service.js";

export const GET = route({}, async ({ ctx, params }) =>
  ok(await svc.getProjectWorkspace(ctx, params.id), "Project workspace loaded")
);

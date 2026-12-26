// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../../../lib/server/route.js";
import { created } from "../../../../../lib/server/responses.js";
import * as svc from "../../../../../lib/services/teams.service.js";

export const POST = route({ roles: ["user"] }, async ({ ctx, params }) => created(await svc.claimLeadership(ctx, params.id), "Leadership claimed"));

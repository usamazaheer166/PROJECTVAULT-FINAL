// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../../lib/server/route.js";
import { ok } from "../../../../lib/server/responses.js";
import * as svc from "../../../../lib/services/teams.service.js";
import * as tv from "../../../../lib/validations/teams.validation.js";

export const GET = route({}, async ({ ctx, params }) => ok(await svc.getTeam(ctx, params.id), "Team retrieved"));
export const PATCH = route({ body: tv.updateTeamBody }, async ({ ctx, params, body }) => ok(await svc.updateTeam(ctx, params.id, body), "Team updated"));

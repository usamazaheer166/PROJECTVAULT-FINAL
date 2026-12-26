// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../../../lib/server/route.js";
import { ok, created } from "../../../../../lib/server/responses.js";
import * as svc from "../../../../../lib/services/teams.service.js";
import * as tv from "../../../../../lib/validations/teams.validation.js";

export const GET = route({}, async ({ ctx, params }) => ok(await svc.listMembers(ctx, params.id), "Team members retrieved"));
export const POST = route({ roles: ["user", "admin"], body: tv.addMemberBody, rateLimit: "lookup" }, async ({ ctx, params, body }) =>
  created(await svc.addMember(ctx, params.id, tv.checkAddMember(body, ctx)), "Member added"));

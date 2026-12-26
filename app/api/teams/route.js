// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../lib/server/route.js";
import { ok, created } from "../../../lib/server/responses.js";
import { parsePagination, pageMeta } from "../../../lib/server/pagination.js";
import * as svc from "../../../lib/services/teams.service.js";
import * as tv from "../../../lib/validations/teams.validation.js";

export const GET = route({}, async ({ ctx, query }) => {
  const paging = parsePagination(query, tv.TEAM_PAGING);
  const { rows, total } = await svc.listTeams(ctx, tv.teamFilters(query), paging);
  return ok(rows, "Teams retrieved", pageMeta(paging, total));
});
export const POST = route({ roles: ["user"], body: tv.createTeamBody }, async ({ ctx, body }) =>
  created(await svc.createTeam(ctx, body), "Team created"));

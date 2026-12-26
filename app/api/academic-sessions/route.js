// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../lib/server/route.js";
import { ok, created } from "../../../lib/server/responses.js";
import { parsePagination, pageMeta } from "../../../lib/server/pagination.js";
import * as svc from "../../../lib/services/reference.service.js";
import { SESSION_PAGING, sessionFilters, createSessionBody } from "../../../lib/validations/users.validation.js";

export const GET = route({}, async ({ ctx, query }) => {
  const paging = parsePagination(query, SESSION_PAGING);
  const { rows, total } = await svc.listSessions(ctx, sessionFilters(query), paging);
  return ok(rows, "Academic sessions retrieved", pageMeta(paging, total));
});
export const POST = route({ roles: ["admin"], body: createSessionBody }, async ({ ctx, body }) =>
  created(await svc.createSession(ctx, body), "Academic session created"));

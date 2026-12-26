// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../lib/server/route.js";
import { ok } from "../../../lib/server/responses.js";
import { parsePagination, pageMeta } from "../../../lib/server/pagination.js";
import * as svc from "../../../lib/services/users.service.js";
import { USER_PAGING, userFilters } from "../../../lib/validations/users.validation.js";

export const GET = route({}, async ({ ctx, query }) => {
  const paging = parsePagination(query, USER_PAGING);
  const { rows, total } = await svc.listUsers(ctx, userFilters(query), paging);
  return ok(rows, "Users retrieved", pageMeta(paging, total));
});

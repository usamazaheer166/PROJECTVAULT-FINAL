// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../lib/server/route.js";
import { ok } from "../../../lib/server/responses.js";
import { parsePagination, pageMeta } from "../../../lib/server/pagination.js";
import * as svc from "../../../lib/services/notifications.service.js";
import { NOTIFICATION_PAGING } from "../../../lib/validations/documents.validation.js";
import { enumParam, boolParam } from "../../../lib/validations/common.validation.js";
import { NOTIFICATION_TYPES } from "../../../lib/server/constants.js";

export const GET = route({}, async ({ ctx, query }) => {
  const paging = parsePagination(query, NOTIFICATION_PAGING);
  const filters = { unread: boolParam(query, "unread"), type: enumParam(query, "type", NOTIFICATION_TYPES) };
  const { rows, total } = await svc.listNotifications(ctx, filters, paging);
  return ok(rows, "Notifications retrieved", pageMeta(paging, total));
});

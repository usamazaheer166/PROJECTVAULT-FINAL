import { route } from "../../../../../../../../lib/server/route.js";
import { ok, noContent } from "../../../../../../../../lib/server/responses.js";
import * as svc from "../../../../../../../../lib/services/collaboration.service.js";
import * as cv from "../../../../../../../../lib/validations/collaboration.validation.js";

export const PATCH = route({ body: cv.updateChecklistBody }, async ({ ctx, params, body }) =>
  ok(await svc.updateChecklistItem(ctx, params.id, params.taskId, params.itemId, body), "Subtask updated")
);

export const DELETE = route({}, async ({ ctx, params }) => {
  await svc.deleteChecklistItem(ctx, params.id, params.taskId, params.itemId);
  return noContent();
});

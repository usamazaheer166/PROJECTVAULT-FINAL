import { route } from "../../../../../../lib/server/route.js";
import { ok, noContent } from "../../../../../../lib/server/responses.js";
import * as svc from "../../../../../../lib/services/collaboration.service.js";
import * as cv from "../../../../../../lib/validations/collaboration.validation.js";

export const PATCH = route({ body: cv.updateTaskBody }, async ({ ctx, params, body }) =>
  ok(await svc.updateTask(ctx, params.id, params.taskId, body), "Task updated")
);

export const DELETE = route({ rateLimit: "sensitive" }, async ({ ctx, params }) => {
  await svc.deleteTask(ctx, params.id, params.taskId);
  return noContent();
});

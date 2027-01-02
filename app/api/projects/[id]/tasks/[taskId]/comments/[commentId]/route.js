import { route } from "../../../../../../../../lib/server/route.js";
import { ok, noContent } from "../../../../../../../../lib/server/responses.js";
import * as svc from "../../../../../../../../lib/services/collaboration.service.js";
import * as cv from "../../../../../../../../lib/validations/collaboration.validation.js";

export const PATCH = route({ body: cv.updateCommentBody }, async ({ ctx, params, body }) =>
  ok(await svc.updateTaskComment(ctx, params.id, params.taskId, params.commentId, body), "Comment updated")
);

export const DELETE = route({}, async ({ ctx, params }) => {
  await svc.deleteTaskComment(ctx, params.id, params.taskId, params.commentId);
  return noContent();
});

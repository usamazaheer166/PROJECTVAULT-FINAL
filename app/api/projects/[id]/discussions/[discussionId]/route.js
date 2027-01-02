import { route } from "../../../../../../lib/server/route.js";
import { ok, noContent } from "../../../../../../lib/server/responses.js";
import * as svc from "../../../../../../lib/services/collaboration.service.js";
import * as cv from "../../../../../../lib/validations/collaboration.validation.js";

export const PATCH = route({ body: cv.updateDiscussionBody }, async ({ ctx, params, body }) =>
  ok(await svc.updateDiscussion(ctx, params.id, params.discussionId, body), "Discussion updated")
);

export const DELETE = route({}, async ({ ctx, params }) => {
  await svc.deleteDiscussion(ctx, params.id, params.discussionId);
  return noContent();
});

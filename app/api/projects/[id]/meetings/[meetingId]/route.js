import { route } from "../../../../../../lib/server/route.js";
import { ok, noContent } from "../../../../../../lib/server/responses.js";
import * as svc from "../../../../../../lib/services/collaboration.service.js";
import * as cv from "../../../../../../lib/validations/collaboration.validation.js";

export const PATCH = route({ body: cv.updateMeetingBody }, async ({ ctx, params, body }) =>
  ok(await svc.updateMeeting(ctx, params.id, params.meetingId, body), "Meeting updated")
);

export const DELETE = route({}, async ({ ctx, params }) => {
  await svc.deleteMeeting(ctx, params.id, params.meetingId);
  return noContent();
});

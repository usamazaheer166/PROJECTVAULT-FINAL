// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../../lib/server/route.js";
import { ok, created } from "../../../../lib/server/responses.js";
import * as svc from "../../../../lib/services/feedback.service.js";
import * as wv from "../../../../lib/validations/work.validation.js";

export const GET = route({}, async ({ ctx, params }) => ok(await svc.getFeedback(ctx, params.id), "Feedback retrieved"));
/** Feedback is append-only; PATCH records a correction that supersedes the original. */
export const PATCH = route({ roles: ["worker"], body: wv.correctFeedbackBody, bodyOptions: { requireAtLeastOne: true } }, async ({ ctx, params, body }) =>
  created(await svc.correctFeedback(ctx, params.id, body), "Feedback correction recorded"));

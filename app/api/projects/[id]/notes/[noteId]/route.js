import { route } from "../../../../../../lib/server/route.js";
import { ok, noContent } from "../../../../../../lib/server/responses.js";
import * as svc from "../../../../../../lib/services/collaboration.service.js";
import * as cv from "../../../../../../lib/validations/collaboration.validation.js";

export const PATCH = route({ body: cv.updateNoteBody }, async ({ ctx, params, body }) =>
  ok(await svc.updateNote(ctx, params.id, params.noteId, body), "Project note updated")
);

export const DELETE = route({}, async ({ ctx, params }) => {
  await svc.deleteNote(ctx, params.id, params.noteId);
  return noContent();
});

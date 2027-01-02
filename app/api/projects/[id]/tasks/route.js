import { route } from "../../../../../lib/server/route.js";
import { created } from "../../../../../lib/server/responses.js";
import * as svc from "../../../../../lib/services/collaboration.service.js";
import * as cv from "../../../../../lib/validations/collaboration.validation.js";

export const POST = route({ body: cv.createTaskBody }, async ({ ctx, params, body }) =>
  created(await svc.createTask(ctx, params.id, body), "Task created")
);

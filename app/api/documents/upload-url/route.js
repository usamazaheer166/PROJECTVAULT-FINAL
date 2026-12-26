// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../../lib/server/route.js";
import { ok } from "../../../../lib/server/responses.js";
import * as svc from "../../../../lib/services/documents.service.js";
import * as dv from "../../../../lib/validations/documents.validation.js";

export const POST = route({ rateLimit: "upload", body: dv.uploadUrlBody }, async ({ ctx, body }) =>
  ok(await svc.createUploadUrl(ctx, body), "Upload URL created"));

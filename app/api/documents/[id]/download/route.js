// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../../../lib/server/route.js";
import { ok } from "../../../../../lib/server/responses.js";
import * as svc from "../../../../../lib/services/documents.service.js";

export const GET = route({ rateLimit: "sensitive" }, async ({ ctx, params }) => ok(await svc.getDownloadUrl(ctx, params.id), "Signed download URL created"));

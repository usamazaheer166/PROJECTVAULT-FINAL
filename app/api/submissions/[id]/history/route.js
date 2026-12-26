// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../../../lib/server/route.js";
import { ok } from "../../../../../lib/server/responses.js";
import * as svc from "../../../../../lib/services/submissions.service.js";

export const GET = route({}, async ({ ctx, params }) => ok(await svc.submissionHistory(ctx, params.id), "Submission history retrieved"));

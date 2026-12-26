// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../../lib/server/route.js";
import { ok } from "../../../../lib/server/responses.js";
import { verifyCronSecret, runDeadlineJobs } from "../../../../lib/services/cron.service.js";

export const dynamic = "force-dynamic";
export const GET = route({ auth: false }, async ({ request }) => {
  verifyCronSecret(request);
  return ok(await runDeadlineJobs(), "Deadline jobs completed");
});

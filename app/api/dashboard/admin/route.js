// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../../lib/server/route.js";
import { ok } from "../../../../lib/server/responses.js";
import * as svc from "../../../../lib/services/dashboard.service.js";

export const GET = route({ roles: ["admin"] }, async ({ ctx }) => ok(await svc.adminDashboard(ctx), "Admin dashboard retrieved"));

// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../../lib/server/route.js";
import { ok } from "../../../../lib/server/responses.js";
import * as svc from "../../../../lib/services/notifications.service.js";

export const POST = route({}, async ({ ctx }) => ok(await svc.markAllRead(ctx), "Notifications marked as read"));

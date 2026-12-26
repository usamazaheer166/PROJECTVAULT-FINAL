// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../../../lib/server/route.js";
import { ok } from "../../../../../lib/server/responses.js";
import * as svc from "../../../../../lib/services/notifications.service.js";

export const PATCH = route({}, async ({ ctx, params }) => ok(await svc.markRead(ctx, params.id), "Notification marked as read"));

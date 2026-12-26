// Role-scoped dashboard snapshot (read-only). RLS of the caller decides every row; see workspace.service.js.
import { route } from "../../../lib/server/route.js";
import { ok } from "../../../lib/server/responses.js";
import { getWorkspace } from "../../../lib/services/workspace.service.js";

export const dynamic = "force-dynamic";
export const GET = route({}, async ({ ctx }) => ok(await getWorkspace(ctx), "Workspace retrieved"));

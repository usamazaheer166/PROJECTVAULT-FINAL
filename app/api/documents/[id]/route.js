// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../../lib/server/route.js";
import { ok, noContent } from "../../../../lib/server/responses.js";
import * as svc from "../../../../lib/services/documents.service.js";

export const GET = route({}, async ({ ctx, params }) => ok(await svc.getDocument(ctx, params.id), "Document retrieved"));
export const DELETE = route({ rateLimit: "sensitive" }, async ({ ctx, params }) => {
  const r = await svc.deleteDocument(ctx, params.id);
  return r.orphanedObject ? ok(r, "Document deleted; storage cleanup pending", { warnings: [{ code: "STORAGE_ORPHAN" }] }) : noContent();
});

// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../lib/server/route.js";
import { ok, created } from "../../../lib/server/responses.js";
import { parsePagination, pageMeta } from "../../../lib/server/pagination.js";
import * as svc from "../../../lib/services/documents.service.js";
import * as dv from "../../../lib/validations/documents.validation.js";

export const GET = route({}, async ({ ctx, query }) => {
  const paging = parsePagination(query, dv.DOCUMENT_PAGING);
  const { rows, total } = await svc.listDocuments(ctx, dv.documentFilters(query), paging);
  return ok(rows, "Documents retrieved", pageMeta(paging, total));
});
/** Register metadata for an object the client already uploaded via /api/documents/upload-url. */
export const POST = route({ rateLimit: "upload", body: dv.registerBody }, async ({ ctx, body }) =>
  created(await svc.registerDocument(ctx, body), "Document registered"));

// Route Handler — thin wrapper; logic lives in lib/services, validation in lib/validations.
import { route } from "../../../../lib/server/route.js";
import { created } from "../../../../lib/server/responses.js";
import * as svc from "../../../../lib/services/documents.service.js";
import { validate } from "../../../../lib/server/validation.js";
import { v } from "../../../../lib/server/validation.js";
import { DOCUMENT_CATEGORIES } from "../../../../lib/server/constants.js";
import { payloadTooLarge, badRequest, unsupportedMedia } from "../../../../lib/server/errors.js";

export const POST = route({ rateLimit: "upload" }, async ({ request, ctx }) => {
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > svc.directUploadLimit() + 512 * 1024) throw payloadTooLarge("This file is too large for direct upload. Use /api/documents/upload-url.");
  if (!(request.headers.get("content-type") || "").toLowerCase().startsWith("multipart/form-data")) throw unsupportedMedia("Content-Type must be multipart/form-data");
  let form;
  try { form = await request.formData(); } catch { throw badRequest("Invalid multipart body", null, "INVALID_BODY"); }
  const file = form.get("file");
  const text = (k) => (form.has(k) && form.get(k) !== "" ? String(form.get(k)) : undefined);
  const fields = validate(
    Object.fromEntries(["projectId", "submissionId", "category"].map((k) => [k, text(k)]).filter(([, val]) => val !== undefined)),
    { projectId: v.uuid(), submissionId: v.uuid().optional(), category: v.oneOf(DOCUMENT_CATEGORIES) },
  );
  return created(await svc.uploadDirect(ctx, { file, ...fields }), "Document uploaded");
});

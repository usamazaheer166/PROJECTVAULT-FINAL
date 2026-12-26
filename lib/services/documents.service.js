/**
 * Document storage. Contract: DATABASE_HANDOFF.md §13–14 and migrations 012/026/027.
 *  - Buckets are private. Downloads are short-lived signed URLs created with the USER's session (storage RLS applies).
 *  - Object path = <project_id>/<submission_id|general>/<file_name>; file_name must equal the last path segment (DB CHECK),
 *    so uniqueness is achieved by suffixing the sanitised name with random hex (no upsert, no overwrite).
 *  - Order: (submission row already exists) → upload object → insert documents row → on failure remove the object.
 *
 * VERCEL LIMIT: request bodies to Route Handlers are capped (~4.5 MB). Multipart upload is therefore limited to
 * DIRECT_UPLOAD_MAX_BYTES (default 4 MB). Larger files use: POST /documents/upload-url → client uploads to the
 * signed URL → POST /documents (register).
 */
import { randomBytes } from "node:crypto";
import { one, many } from "./_shared.js";
import { applyPaging } from "../server/pagination.js";
import { assertDb, badRequest, forbidden, notFound, payloadTooLarge, unsupportedMedia, validationFailed, conflict, ApiError } from "../server/errors.js";
import { BUCKETS, MIME_BY_EXT, BLOCKED_EXT_BY_BUCKET } from "../server/constants.js";
import { isUuid } from "../server/validation.js";
import { auditEvent } from "../server/audit.js";

const COLS = "id, project_id, submission_id, uploaded_by, file_name, file_path, file_type, mime_type, file_size, document_category, bucket_name, created_at, uploader:profiles!documents_uploaded_by_fkey(id, full_name)";
export const PROPOSAL_MAX_BYTES = 10 * 1024 * 1024; // frontend contract (FRONTEND_HANDOFF.md §9)
export const SIGNED_URL_TTL_SECONDS = 60;

export const directUploadLimit = () => {
  const n = Number(process.env.DIRECT_UPLOAD_MAX_BYTES);
  return Number.isInteger(n) && n > 0 ? n : 4 * 1024 * 1024;
};

/** Strip any path, normalise, keep a safe character set. Returns { base, ext } with ext lowercase, no dot. */
export function sanitizeFileName(original) {
  const raw = String(original ?? "").normalize("NFKC");
  const leaf = raw.split(/[\\/]/).pop() || "";
  const dot = leaf.lastIndexOf(".");
  if (dot <= 0 || dot === leaf.length - 1) throw validationFailed([{ field: "fileName", message: "must include a file extension" }]);
  const ext = leaf.slice(dot + 1).toLowerCase();
  let base = leaf.slice(0, dot).replace(/[^A-Za-z0-9._-]+/g, "_").replace(/\.{2,}/g, ".").replace(/^[._-]+|[._-]+$/g, "");
  base = base.slice(0, 100) || "file";
  if (!/^[a-z0-9]{1,10}$/.test(ext)) throw validationFailed([{ field: "fileName", message: "has an invalid extension" }]);
  return { base, ext };
}

export function validateFileMeta({ fileName, mimeType, size, bucket, category }) {
  const { base, ext } = sanitizeFileName(fileName);
  const allowedMimes = MIME_BY_EXT[ext];
  if (!allowedMimes) throw unsupportedMedia(`File type .${ext} is not allowed`);
  if ((BLOCKED_EXT_BY_BUCKET[bucket.name] || []).includes(ext)) throw unsupportedMedia(`.${ext} files are not accepted in this location`);
  if (!allowedMimes.includes(String(mimeType).toLowerCase())) throw unsupportedMedia("The declared MIME type does not match the file extension");
  if (!Number.isInteger(size) || size <= 0) throw badRequest("File is empty or its size is invalid", null, "INVALID_FILE_SIZE");
  if (size > bucket.maxBytes) throw payloadTooLarge(`File exceeds the ${Math.round(bucket.maxBytes / 1048576)} MB limit`);
  if (category === "proposal" && size > PROPOSAL_MAX_BYTES) throw payloadTooLarge("Proposal files are limited to 10 MB");
  return { base, ext, mime: String(mimeType).toLowerCase() };
}

/** Leading-bytes check for multipart uploads (defence against a mislabelled body). */
export function magicBytesMatch(ext, buf) {
  const startsWith = (...bytes) => bytes.every((b, i) => buf[i] === b);
  switch (ext) {
    case "pdf": return startsWith(0x25, 0x50, 0x44, 0x46);
    case "zip": case "docx": case "pptx": case "xlsx": return startsWith(0x50, 0x4b, 0x03, 0x04) || startsWith(0x50, 0x4b, 0x05, 0x06);
    case "doc": case "ppt": case "xls": return startsWith(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1);
    case "png": return startsWith(0x89, 0x50, 0x4e, 0x47);
    case "jpg": case "jpeg": return startsWith(0xff, 0xd8, 0xff);
    case "mp4": return buf.length >= 12 && buf[4] === 0x66 && buf[5] === 0x74 && buf[6] === 0x79 && buf[7] === 0x70; // "ftyp" box at offset 4
    case "txt": return !buf.subarray(0, 1024).includes(0);
    default: return false;
  }
}

/**
 * Signed-URL uploads bypass the server, so the CONTENT is verified after the fact: read the first 16 bytes of the stored
 * object through a short-lived signed URL (HTTP Range), compare with the declared extension, and delete the object on a
 * mismatch. `fetchImpl` is injectable for tests.
 */
export async function verifyStoredObject(ctx, bucketName, path, ext, fetchImpl = fetch) {
  const signed = await ctx.supabase.storage.from(bucketName).createSignedUrl(path, 30);
  if (signed.error || !signed.data?.signedUrl) throw new ApiError(502, "STORAGE_VERIFY_FAILED", "The uploaded file could not be verified");
  let head;
  try {
    const res = await fetchImpl(signed.data.signedUrl, { headers: { Range: "bytes=0-15" } });
    if (!res.ok && res.status !== 206) throw new Error(String(res.status));
    head = Buffer.from(await res.arrayBuffer()).subarray(0, 16);
  } catch {
    throw new ApiError(502, "STORAGE_VERIFY_FAILED", "The uploaded file could not be verified");
  }
  if (!magicBytesMatch(ext, head)) {
    await ctx.supabase.storage.from(bucketName).remove([path]).catch(() => {});
    throw unsupportedMedia("File contents do not match its extension");
  }
}

/** Resolve bucket + object path after verifying the caller can see the project (and the submission belongs to it). */
export async function planUpload(ctx, { projectId, submissionId, category, fileName, mimeType, size }) {
  await one(ctx.supabase.from("projects").select("id").eq("id", projectId), "Project");
  if (submissionId) {
    await one(ctx.supabase.from("submissions").select("id").eq("id", submissionId).eq("project_id", projectId), "Submission");
  }
  const bucket = submissionId ? BUCKETS.submissions : BUCKETS.documents;
  const meta = validateFileMeta({ fileName, mimeType, size, bucket, category });
  const stored = `${meta.base}-${randomBytes(4).toString("hex")}.${meta.ext}`;
  return { bucket, fileName: stored, fileType: meta.ext, mimeType: meta.mime, path: `${projectId}/${submissionId || "general"}/${stored}` };
}

async function insertDocument(ctx, plan, { projectId, submissionId, category, size }) {
  const res = await ctx.supabase.from("documents").insert({
    project_id: projectId, submission_id: submissionId || null, uploaded_by: ctx.user.id, file_name: plan.fileName,
    file_path: plan.path, bucket_name: plan.bucket.name, file_type: plan.fileType, mime_type: plan.mimeType,
    file_size: size, document_category: category,
  }).select("id").maybeSingle();
  if (res.error || !res.data) {
    await ctx.supabase.storage.from(plan.bucket.name).remove([plan.path]).catch(() => {}); // clean orphan
    if (res.error) assertDb(res, "Saving document metadata");
    throw new ApiError(500, "DOCUMENT_METADATA_FAILED", "The file could not be saved");
  }
  return res.data.id;
}

/** Multipart upload of a small file through the server. */
export async function uploadDirect(ctx, { file, projectId, submissionId, category }) {
  if (!file || typeof file.arrayBuffer !== "function") throw badRequest("A file is required", [{ field: "file", message: "is required" }], "FILE_REQUIRED");
  if (file.size > directUploadLimit()) {
    throw payloadTooLarge("This file is too large for direct upload. Use /api/documents/upload-url instead.");
  }
  const plan = await planUpload(ctx, { projectId, submissionId, category, fileName: file.name, mimeType: file.type, size: file.size });
  const buf = Buffer.from(await file.arrayBuffer());
  if (!magicBytesMatch(plan.fileType, buf)) throw unsupportedMedia("File contents do not match its extension");
  const up = await ctx.supabase.storage.from(plan.bucket.name).upload(plan.path, buf, { contentType: plan.mimeType, upsert: false });
  if (up.error) {
    const status = Number(up.error.statusCode || up.error.status);
    if (status === 403 || /row-level security|not authorized|policy/i.test(up.error.message || "")) throw forbidden("You may not upload files to this project");
    if (status === 409 || /exists|duplicate/i.test(up.error.message || "")) throw conflict("A file with this name already exists", "DUPLICATE");
    throw new ApiError(502, "STORAGE_UPLOAD_FAILED", "The file could not be uploaded to storage");
  }
  const id = await insertDocument(ctx, plan, { projectId, submissionId, category, size: file.size });
  auditEvent(ctx, "document.upload", { type: "document", id }, { projectId, bytes: file.size });
  return getDocument(ctx, id);
}

/** Step 1 of the large-file flow: validate and return a signed upload URL (storage insert RLS is checked here). */
export async function createUploadUrl(ctx, input) {
  const plan = await planUpload(ctx, input);
  const res = await ctx.supabase.storage.from(plan.bucket.name).createSignedUploadUrl(plan.path);
  if (res.error || !res.data) throw forbidden("You may not upload files to this project");
  return { bucket: plan.bucket.name, path: plan.path, fileName: plan.fileName, fileType: plan.fileType, mimeType: plan.mimeType, token: res.data.token, signedUrl: res.data.signedUrl };
}

/** Step 3: after the browser uploaded the object, verify it exists with the declared size, then store metadata. */
export async function registerDocument(ctx, { projectId, submissionId, category, filePath, fileName, mimeType, size }) {
  const bucket = submissionId ? BUCKETS.submissions : BUCKETS.documents;
  const parts = String(filePath).split("/");
  const expectedFolder = `${projectId}/${submissionId || "general"}`;
  if (parts.length !== 3 || `${parts[0]}/${parts[1]}` !== expectedFolder || parts[2] !== fileName || parts.some((p) => p === ".." || p === "." || p === "")) {
    throw badRequest("filePath does not match the required path convention", null, "INVALID_PATH");
  }
  if (parts[1] !== "general" && !isUuid(parts[1])) throw badRequest("filePath does not match the required path convention", null, "INVALID_PATH");
  const { ext } = sanitizeFileName(fileName);
  const meta = validateFileMeta({ fileName, mimeType, size, bucket, category });
  if (meta.ext !== ext) throw badRequest("Invalid file type", null, "INVALID_FILE");
  await one(ctx.supabase.from("projects").select("id").eq("id", projectId), "Project");
  const listed = await ctx.supabase.storage.from(bucket.name).list(expectedFolder, { search: fileName, limit: 5 });
  const obj = (listed.data || []).find((o) => o.name === fileName);
  if (!obj) throw notFound("Uploaded file");
  const actual = Number(obj.metadata?.size);
  if (Number.isFinite(actual) && actual !== size) {
    await ctx.supabase.storage.from(bucket.name).remove([filePath]).catch(() => {});
    throw badRequest("Declared file size does not match the uploaded object", null, "SIZE_MISMATCH");
  }
  await verifyStoredObject(ctx, bucket.name, filePath, meta.ext, ctx.fetchImpl || fetch); // ctx.fetchImpl: test seam only
  const plan = { bucket, fileName, fileType: meta.ext, mimeType: meta.mime, path: filePath };
  const id = await insertDocument(ctx, plan, { projectId, submissionId, category, size });
  auditEvent(ctx, "document.register", { type: "document", id }, { projectId, bytes: size });
  return getDocument(ctx, id);
}

export async function listDocuments(ctx, f, paging) {
  let q = ctx.supabase.from("documents").select(COLS, { count: "exact" });
  if (f.projectId) q = q.eq("project_id", f.projectId);
  if (f.submissionId) q = q.eq("submission_id", f.submissionId);
  if (f.category) q = q.in("document_category", f.category);
  return many(applyPaging(q, paging), "Listing documents");
}
export const getDocument = (ctx, id) => one(ctx.supabase.from("documents").select(COLS).eq("id", id), "Document");

/** RLS on `documents` decides visibility; storage RLS re-checks when signing. Never uses getPublicUrl. */
export async function getDownloadUrl(ctx, id) {
  const doc = await getDocument(ctx, id);
  const signed = await ctx.supabase.storage.from(doc.bucket_name).createSignedUrl(doc.file_path, SIGNED_URL_TTL_SECONDS, { download: doc.file_name });
  if (signed.error || !signed.data?.signedUrl) throw forbidden("You may not download this file");
  auditEvent(ctx, "document.download", { type: "document", id }, { projectId: doc.project_id });
  return { url: signed.data.signedUrl, expiresInSeconds: SIGNED_URL_TTL_SECONDS, fileName: doc.file_name, mimeType: doc.mime_type };
}

/** Delete metadata first (RLS: uploader while open, or admin), then the object. A storage failure is reported, not hidden. */
export async function deleteDocument(ctx, id) {
  const doc = await getDocument(ctx, id);
  const del = assertDb(await ctx.supabase.from("documents").delete().eq("id", id).select("id"), "Deleting document");
  if (!del.data?.length) throw forbidden("You may not delete this document");
  const path = doc.file_path;
  const rm = await ctx.supabase.storage.from(doc.bucket_name).remove([path]);
  auditEvent(ctx, "document.delete", { type: "document", id }, { projectId: doc.project_id, storageRemoved: !rm.error });
  return { orphanedObject: rm.error ? { bucket: doc.bucket_name, path } : null };
}

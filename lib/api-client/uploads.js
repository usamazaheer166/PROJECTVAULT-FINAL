import { api, uploadLargeFile } from "./client";

/** Direct multipart uploads are capped server-side (DIRECT_UPLOAD_MAX_BYTES, default 4 MB; Vercel body limit ~4.5 MB). */
export const DIRECT_UPLOAD_MAX = 4 * 1024 * 1024 - 64 * 1024;

/** document_category values accepted by the API/DB for a submission file, chosen from the extension. */
export function submissionCategory(fileName) {
  const ext = String(fileName).split(".").pop().toLowerCase();
  if (ext === "zip") return "source_code";
  if (ext === "pptx") return "presentation";
  if (ext === "mp4") return "supporting";
  return "milestone_report";
}

/** Maps API validation details ([{field,message}]) to { field: message } for FormField error props. */
export function fieldErrors(error) {
  const out = {};
  if (Array.isArray(error?.details)) for (const d of error.details) if (d?.field && !out[d.field]) out[d.field] = d.message;
  return out;
}

/**
 * Upload files one by one (direct for small files, signed URL for large ones). Never throws: returns which files
 * succeeded and which failed (with the server's message) so the caller can report honestly and retry only the failures.
 */
export async function uploadFiles({ files, projectId, submissionId, categoryFor }) {
  const uploaded = []; const failed = []; const records = [];
  for (const file of files) {
    const category = categoryFor(file.name);
    try {
      let record = null;
      if (file.size <= DIRECT_UPLOAD_MAX) {
        const form = new FormData();
        form.set("file", file); form.set("projectId", projectId); form.set("category", category);
        if (submissionId) form.set("submissionId", submissionId);
        const res = await api.upload("/documents/upload", form);
        record = res?.data || null;
      } else {
        record = await uploadLargeFile({ file, projectId, submissionId, category });
      }
      uploaded.push(file);
      if (record) records.push(record);
    } catch (error) {
      failed.push({ file, error });
    }
  }
  return { uploaded, failed, records };
}

/**
 * Downloads a private document through a 60-second signed URL created for the current session.
 * Uses a programmatic <a download> click (never blocked by browser popup blockers after async await).
 */
export async function openDocument(documentId) {
  const { data } = await api.get(`/documents/${documentId}/download`);
  const url = data?.url || data?.signedUrl;
  if (!url) throw new Error("The download link could not be created");
  const a = document.createElement("a");
  a.href = url;
  a.download = data?.fileName || "document";
  a.rel = "noopener noreferrer";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

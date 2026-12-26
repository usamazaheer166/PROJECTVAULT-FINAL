/**
 * Browser-side API client (INTEGRATION LAYER — not yet wired into any component).
 * Replaces the mock selectors in lib/data.js one call at a time. It unwraps the standard envelope and throws
 * ApiClientError (with `status`, `code`, `details`) so components can drive their existing loading/error states.
 *
 * Auth: same-origin requests send the Supabase session cookie (credentials: "include"); the server authenticates through
 * lib/supabase/server.js. No token is read or stored in browser JavaScript.
 */
export class ApiClientError extends Error {
  constructor(message, { status, code, details } = {}) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function toQuery(params) {
  const sp = new URLSearchParams();
  for (const [k, val] of Object.entries(params || {})) {
    if (val === undefined || val === null || val === "") continue;
    sp.set(k, Array.isArray(val) ? val.join(",") : String(val));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export async function apiRequest(method, path, { query, body, formData, signal } = {}) {
  const headers = { Accept: "application/json" };
  let payload;
  if (formData) payload = formData; // browser sets the multipart boundary
  else if (body !== undefined) { headers["Content-Type"] = "application/json"; payload = JSON.stringify(body); }
  const res = await fetch(`/api${path}${toQuery(query)}`, { method, headers, body: payload, signal, credentials: "include", cache: "no-store" });
  if (res.status === 204) return { data: null, meta: {} };
  let json = null;
  try { json = await res.json(); } catch { /* non-JSON error page */ }
  if (!res.ok || !json?.success) {
    throw new ApiClientError(json?.message || `Request failed (${res.status})`, { status: res.status, code: json?.error?.code, details: json?.error?.details });
  }
  return { data: json.data, meta: json.meta || {}, message: json.message };
}

export const api = {
  get: (path, query, opts) => apiRequest("GET", path, { query, ...opts }),
  post: (path, body, opts) => apiRequest("POST", path, { body, ...opts }),
  patch: (path, body, opts) => apiRequest("PATCH", path, { body, ...opts }),
  del: (path, opts) => apiRequest("DELETE", path, opts),
  upload: (path, formData, opts) => apiRequest("POST", path, { formData, ...opts }),
};

/** Large-file flow: signed upload URL → direct PUT to Storage → register metadata. */
export async function uploadLargeFile({ file, projectId, submissionId, category }, onProgress) {
  const { data: plan } = await api.post("/documents/upload-url", { projectId, submissionId, category, fileName: file.name, mimeType: file.type, size: file.size });
  const put = await fetch(plan.signedUrl, { method: "PUT", headers: { "Content-Type": file.type, "x-upsert": "false" }, body: file });
  if (!put.ok) throw new ApiClientError("Upload to storage failed", { status: put.status, code: "STORAGE_UPLOAD_FAILED" });
  onProgress?.(1);
  const { data } = await api.post("/documents", { projectId, submissionId, category, filePath: plan.path, fileName: plan.fileName, mimeType: plan.mimeType, size: file.size });
  return data;
}

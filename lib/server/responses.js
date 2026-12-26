/**
 * Standard JSON envelopes. Uses the Web `Response` API so route handlers are
 * testable under plain Node and run unchanged on Vercel.
 *
 * Success: { success:true, message, data, meta }
 * Error:   { success:false, message, error:{ code, details } }
 */
import { ApiError } from "./errors.js";

const PRIVATE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  Vary: "Cookie, Authorization",
  "X-Content-Type-Options": "nosniff",
};

function json(body, status, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...PRIVATE_HEADERS, ...extraHeaders },
  });
}

export const ok = (data = null, message = "Operation completed successfully", meta = {}) =>
  json({ success: true, message, data, meta }, 200);

export const created = (data = null, message = "Resource created successfully", meta = {}) =>
  json({ success: true, message, data, meta }, 201);

export const noContent = () => new Response(null, { status: 204, headers: PRIVATE_HEADERS });

export const failure = (status, code, message, details = null, headers = {}) =>
  json({ success: false, message, error: { code, details } }, status, headers);

/** Convert any thrown value into a safe response. Unknown errors never leak internals. */
export function errorResponse(err) {
  if (err instanceof ApiError) {
    const headers = {};
    if (err.status === 429 && err.details?.retryAfterSeconds) headers["Retry-After"] = String(err.details.retryAfterSeconds);
    return failure(err.status, err.code, err.message, err.details, headers);
  }
  // Log server-side only; never return stack traces or messages.
  console.error("[api] unexpected error:", err?.message || err);
  return failure(500, "INTERNAL_ERROR", "An unexpected error occurred");
}

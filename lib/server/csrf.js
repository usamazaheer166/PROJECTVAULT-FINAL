/**
 * CSRF defence for cookie-authenticated Route Handlers (Phase 3K).
 *
 * Layers: (1) the Supabase session cookie is SameSite=Lax (library default), so browsers do not attach it to cross-site
 * POST/PUT/PATCH/DELETE requests; (2) this check rejects any state-changing request whose Origin (or, if absent,
 * Sec-Fetch-Site) is not our own origin; (3) JSON/multipart bodies are required by the handlers (no form-encoded bodies).
 * Requests with NEITHER header (non-browser clients) are refused too: the SPA always sends Origin on non-GET fetches.
 */
import { ApiError } from "./errors.js";

function allowedHosts(request) {
  const hosts = new Set();
  try { hosts.add(new URL(request.url).host.toLowerCase()); } catch { /* ignore */ }
  const h = request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (h) hosts.add(h.split(",")[0].trim().toLowerCase());
  try { if (process.env.NEXT_PUBLIC_SITE_URL) hosts.add(new URL(process.env.NEXT_PUBLIC_SITE_URL).host.toLowerCase()); } catch { /* ignore */ }
  return hosts;
}

export function assertSameOrigin(request) {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return;
  const origin = request.headers.get("origin");
  if (origin && origin !== "null") {
    let host;
    try { host = new URL(origin).host.toLowerCase(); } catch { host = null; }
    if (host && allowedHosts(request).has(host)) return;
    throw new ApiError(403, "CSRF_ORIGIN_MISMATCH", "Cross-site request rejected");
  }
  const site = request.headers.get("sec-fetch-site");
  if (site === "same-origin" || site === "none") return;
  throw new ApiError(403, "CSRF_ORIGIN_REQUIRED", "Cross-site request rejected");
}

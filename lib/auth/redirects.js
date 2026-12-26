import { dashboardFor } from "@/lib/auth/roles";
import { AUTH_PAGES, canAccessPath } from "@/lib/auth/permissions";

/**
 * Returns a same-origin relative path or null. Rejects absolute URLs, protocol-relative
 * URLs (//evil.com), backslash tricks, control characters and encoded variants.
 */
export function sanitizeNext(value) {
  if (typeof value !== "string") return null;
  let decoded = value;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return null;
  }
  for (const candidate of [value, decoded]) {
    if (!candidate.startsWith("/")) return null;
    if (candidate.startsWith("//") || candidate.includes("\\")) return null;
    if (/[\u0000-\u001f\u007f]/.test(candidate)) return null;
    if (/^\/[a-z][a-z0-9+.-]*:/i.test(candidate)) return null;
  }
  if (value.length > 512) return null;
  const path = value.split(/[?#]/)[0];
  if (AUTH_PAGES.includes(path) || path.startsWith("/auth/")) return null; // avoid loops
  return value;
}

/** Where to send a freshly authenticated user: the safe intended path if their role may open it, else their dashboard. */
export function resolvePostLoginPath(role, next) {
  const safe = sanitizeNext(next);
  const fallback = dashboardFor(role);
  if (!fallback) return "/login";
  if (!safe) return fallback;
  return canAccessPath(role, safe.split(/[?#]/)[0]) && safe.split(/[?#]/)[0] !== "/" ? safe : fallback;
}

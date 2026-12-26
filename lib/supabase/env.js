/**
 * Supabase environment access. Only NEXT_PUBLIC_* values may reach the browser.
 * NEXT_PUBLIC_* variables must be read with literal property access so Next.js can inline them.
 */
export function getSupabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
  return { url, anonKey };
}

export function isSupabaseConfigured() {
  const { url, anonKey } = getSupabaseEnv();
  return Boolean(url && anonKey && /^https?:\/\//.test(url));
}

/** Name of the session-only marker cookie used when "Remember me" is unchecked. */
export const SESSION_ONLY_COOKIE = "pv-session-only";

/** Remove persistence attributes so the cookie lives only for the browser session. */
export function applySessionOnly(options, sessionOnly) {
  if (!sessionOnly || !options) return options;
  const { maxAge: _maxAge, expires: _expires, ...rest } = options;
  return rest;
}

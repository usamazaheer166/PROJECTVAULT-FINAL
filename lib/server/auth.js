/**
 * API AUTHENTICATION  -  single session architecture (see AUTH_INTEGRATION_DECISION.md).
 * ======================================================================================
 * API Route Handlers authenticate with the SAME Supabase cookie session as the pages and Server Actions
 * (`lib/supabase/server.js`, @supabase/ssr). There is no second token path: no Bearer header, no separate client factory.
 *
 *   AuthContext = {
 *     user:     { id, email },                       // verified with auth.getUser() (a round-trip to Supabase Auth)
 *     profile:  { id, full_name, email, role, department_id, account_status },
 *     role:     "admin" | "worker" | "user",         // canonical DB role from profiles.role
 *     supabase: SupabaseClient                       // cookie-session client acting as the user  -> RLS applies
 *   }
 *
 * Role comes only from profiles.role in the database. Roles/user ids in request bodies, query strings or headers are
 * ignored. Only `account_status = 'active'` accounts are admitted. `setAuthAdapter` remains solely as the unit-test seam.
 */
import { unauthenticated, forbidden, ApiError } from "./errors.js";
import { ROLE_VALUES } from "./constants.js";

const PROFILE_COLUMNS = "id, full_name, email, role, department_id, account_status";

/** Default implementation: cookie session shared with the frontend. */
export async function defaultAuthenticate() {
  // Dynamic import: lib/supabase/server.js needs the Next.js runtime (next/headers, server-only).
  let supabase;
  try {
    const { createClient } = await import("@/lib/supabase/server");
    supabase = await createClient();
  } catch {
    throw new ApiError(500, "SERVER_MISCONFIGURED", "Server configuration is incomplete");
  }
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData?.user) throw unauthenticated("Session expired or invalid");

  const { data: profile, error: profileError } = await supabase
    .from("profiles").select(PROFILE_COLUMNS).eq("id", userData.user.id).maybeSingle();
  if (profileError) throw new ApiError(500, "PROFILE_LOOKUP_FAILED", "Could not load the user profile");
  if (!profile) throw forbidden("No profile exists for this account", "PROFILE_MISSING");

  return buildContext({ user: { id: userData.user.id, email: userData.user.email }, profile, supabase });
}

export function buildContext({ user, profile, supabase }) {
  if (!ROLE_VALUES.includes(profile.role)) throw forbidden("Account has an unrecognised role", "INVALID_ROLE");
  if (profile.account_status !== "active") throw forbidden("This account is not active", "ACCOUNT_INACTIVE");
  return Object.freeze({ user, profile, role: profile.role, supabase });
}

let adapter = defaultAuthenticate;
/** Integration hook (and the test seam). Pass `null` to restore the default. */
export function setAuthAdapter(fn) {
  adapter = fn || defaultAuthenticate;
}

export const getAuthContext = (request) => adapter(request);

/** Throws 403 unless the authenticated role is in `roles`. */
export function requireRole(ctx, roles) {
  if (!roles || roles.length === 0) return ctx;
  if (!roles.includes(ctx.role)) throw forbidden("Your role is not permitted to perform this action", "ROLE_NOT_ALLOWED");
  return ctx;
}

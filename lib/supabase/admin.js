import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "@/lib/supabase/env";

/**
 * Service-role client. BYPASSES RLS. Server-only (guarded by "server-only").
 * Allowed uses in the auth module:
 *   1. reading active departments for the public registration form (anon cannot read them),
 *   2. writing department_id / registration_number on a brand-new student profile,
 *   3. inviting privileged accounts after the caller was verified as an active admin.
 * Never pass caller-supplied role values into it.
 */
export function createAdminClient() {
  const { url } = getSupabaseEnv();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("Service-role access is not configured.");
  }
  return createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
}

export function isAdminClientConfigured() {
  return Boolean(getSupabaseEnv().url && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

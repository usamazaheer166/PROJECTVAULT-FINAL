import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseEnv } from "@/lib/supabase/env";

/**
 * Browser Supabase client (anon key only). Sessions live in cookies managed by
 * @supabase/ssr - never copy tokens into localStorage manually.
 */
export function createClient() {
  const { url, anonKey } = getSupabaseEnv();
  return createBrowserClient(url, anonKey);
}

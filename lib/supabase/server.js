import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { applySessionOnly, getSupabaseEnv, SESSION_ONLY_COOKIE } from "@/lib/supabase/env";

/**
 * Server Supabase client bound to the request cookies (user JWT -> RLS applies).
 * Use in Server Components, Server Actions and Route Handlers.
 * `sessionOnly` forces session cookies (used by login when "Remember me" is off).
 */
export async function createClient({ sessionOnly } = {}) {
  const cookieStore = await cookies();
  const { url, anonKey } = getSupabaseEnv();
  const markedSessionOnly = sessionOnly ?? cookieStore.get(SESSION_ONLY_COOKIE)?.value === "1";

  return createServerClient(url, anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, applySessionOnly(options, markedSessionOnly))
          );
        } catch {
          // Called from a Server Component: cookies are read-only there. The proxy refreshes sessions.
        }
      },
    },
  });
}

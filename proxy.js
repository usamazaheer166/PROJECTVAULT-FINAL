import { updateSession } from "@/lib/supabase/proxy-session";

/** Next.js 16 `proxy` (formerly middleware): session refresh + first-line route protection. */
export async function proxy(request) {
  return updateSession(request);
}

export const config = {
  // Only routes that need a session. Public marketing pages never trigger Supabase calls.
  matcher: ["/student/:path*", "/supervisor/:path*", "/admin/:path*", "/login", "/register", "/forgot-password", "/reset-password"],
};

import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { applySessionOnly, getSupabaseEnv, isSupabaseConfigured, SESSION_ONLY_COOKIE } from "@/lib/supabase/env";
import { isAuthPage, isProtectedPath } from "@/lib/auth/permissions";
import { dashboardFor, roleForPath } from "@/lib/auth/roles";
import { sanitizeNext } from "@/lib/auth/redirects";

/** Redirect while carrying over any refreshed session cookies set on `source`. */
function redirectWithCookies(request, source, pathWithQuery) {
  const response = NextResponse.redirect(new URL(pathWithQuery, request.url));
  source.cookies.getAll().forEach((c) => response.cookies.set(c));
  response.headers.set("Cache-Control", "no-store");
  return response;
}

/**
 * Called from proxy.js: refreshes the Supabase session (cookie rotation), then applies coarse route
 * protection. Server components/actions re-check authoritatively; this is only the first gate.
 */
export async function updateSession(request) {
  const { pathname, search } = request.nextUrl;
  let response = NextResponse.next({ request });
  const protectedPath = isProtectedPath(pathname);

  if (!isSupabaseConfigured()) {
    if (protectedPath) return redirectWithCookies(request, response, "/login?error=not_configured");
    return response;
  }

  const { url, anonKey } = getSupabaseEnv();
  const sessionOnly = request.cookies.get(SESSION_ONLY_COOKIE)?.value === "1";
  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet, headersToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, applySessionOnly(options, sessionOnly)));
        Object.entries(headersToSet || {}).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });

  // getClaims() refreshes an expired access token and verifies the JWT without a network call when possible.
  let userId = null;
  try {
    const { data } = await supabase.auth.getClaims();
    userId = data?.claims?.sub ?? null;
  } catch {
    userId = null;
  }

  if (protectedPath) {
    response.headers.set("Cache-Control", "no-store"); // back button must not reveal data after logout
    if (!userId) {
      const next = sanitizeNext(`${pathname}${search}`);
      return redirectWithCookies(request, response, `/login${next ? `?next=${encodeURIComponent(next)}` : ""}`);
    }
    const { data: profile } = await supabase.from("profiles").select("role, account_status").eq("id", userId).maybeSingle();
    if (!profile) {
      await supabase.auth.signOut({ scope: "local" }).catch(() => {});
      return redirectWithCookies(request, response, "/login?error=missing_profile");
    }
    if (profile.account_status !== "active") {
      await supabase.auth.signOut({ scope: "local" }).catch(() => {});
      return redirectWithCookies(request, response, `/login?error=${profile.account_status === "pending" ? "pending" : profile.account_status === "deactivated" ? "deactivated" : "suspended"}`);
    }
    if (roleForPath(pathname) !== profile.role) {
      return redirectWithCookies(request, response, dashboardFor(profile.role) || "/login");
    }
    return response;
  }

  if (isAuthPage(pathname) && userId) {
    const { data: profile } = await supabase.from("profiles").select("role, account_status").eq("id", userId).maybeSingle();
    if (profile?.account_status === "active" && dashboardFor(profile.role)) {
      return redirectWithCookies(request, response, dashboardFor(profile.role));
    }
  }
  return response;
}

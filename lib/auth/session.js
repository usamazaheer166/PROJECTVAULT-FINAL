import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { fetchOwnProfile } from "@/lib/auth/profile";
import { dashboardFor, isValidRole } from "@/lib/auth/roles";
import { hasPermission } from "@/lib/auth/permissions";

/** Authoritative: validates the JWT with Supabase Auth (getUser), never trusts cookie contents alone. */
export const getCurrentUser = cache(async () => {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  return error ? null : data?.user ?? null;
});

/** Profile of the current user (RLS-scoped), or null when signed out / missing. */
export const getCurrentProfile = cache(async () => {
  const user = await getCurrentUser();
  if (!user) return null;
  try {
    const supabase = await createClient();
    return await fetchOwnProfile(supabase, user.id);
  } catch (err) {
    console.error("[auth:profile]", err?.code || "error");
    return null;
  }
});

export async function getCurrentRole() {
  const profile = await getCurrentProfile();
  return profile && profile.accountStatus === "active" && isValidRole(profile.role) ? profile.role : null;
}

/** Redirects to /login unless a signed-in, ACTIVE user with a profile exists. Returns the profile. */
export async function requireAuth({ next } = {}) {
  const profile = await getCurrentProfile();
  if (!profile) redirect(`/login${next ? `?next=${encodeURIComponent(next)}` : "?error=session_expired"}`);
  if (profile.accountStatus !== "active") redirect(`/login?error=${profile.accountStatus === "pending" ? "pending" : profile.accountStatus === "deactivated" ? "deactivated" : "suspended"}`);
  return profile;
}

/** Requires one of the given canonical roles; other roles are sent to their own dashboard. */
export async function requireRole(roles) {
  const allowed = Array.isArray(roles) ? roles : [roles];
  const profile = await requireAuth();
  if (!allowed.includes(profile.role)) redirect(dashboardFor(profile.role) || "/login");
  return profile;
}

/** For server actions: authorize by named permission. Throws-free: returns profile or null. */
export async function requirePermission(permission) {
  const profile = await getCurrentProfile();
  if (!profile || profile.accountStatus !== "active" || !hasPermission(profile.role, permission)) return null;
  return profile;
}

/** For /login, /register, /forgot-password: signed-in active users go straight to their dashboard. */
export async function redirectIfAuthenticated() {
  const profile = await getCurrentProfile();
  if (profile && profile.accountStatus === "active") redirect(dashboardFor(profile.role) || "/");
}

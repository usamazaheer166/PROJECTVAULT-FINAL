"use server";

import { cookies, headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";
import { isSupabaseConfigured, SESSION_ONLY_COOKIE } from "@/lib/supabase/env";
import { messageFor } from "@/lib/auth/errors";
import { requirePermission } from "@/lib/auth/session";
import { loginWithPassword, provisionPrivilegedAccount, registerStudent, requestPasswordReset, resetPassword, updateOwnProfile } from "@/lib/auth/services";

const notConfigured = () => ({ ok: false, code: "not_configured", message: messageFor("not_configured") });

async function siteUrl() {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  if (configured) return configured.replace(/\/+$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") || h.get("host");
  const proto = h.get("x-forwarded-proto") || (host?.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function loginAction(input) {
  if (!isSupabaseConfigured()) return notConfigured();
  const remember = input?.remember !== false;
  const store = await cookies();
  if (remember) store.delete(SESSION_ONLY_COOKIE);
  else store.set(SESSION_ONLY_COOKIE, "1", { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
  const supabase = await createClient({ sessionOnly: !remember });
  return loginWithPassword({ supabase, input: input || {}, next: input?.next });
}

export async function registerAction(input) {
  if (!isSupabaseConfigured() || !isAdminClientConfigured()) return notConfigured();
  const supabase = await createClient();
  return registerStudent({ supabase, admin: createAdminClient(), input: input || {}, siteUrl: await siteUrl() });
}

export async function forgotPasswordAction(input) {
  if (!isSupabaseConfigured()) return notConfigured();
  const supabase = await createClient();
  return requestPasswordReset({ supabase, email: input?.email, siteUrl: await siteUrl() });
}

export async function resetPasswordAction(input) {
  if (!isSupabaseConfigured()) return notConfigured();
  const supabase = await createClient();
  const result = await resetPassword({ supabase, input: input || {} });
  if (result.ok) (await cookies()).delete(SESSION_ONLY_COOKIE);
  return result;
}

export async function logoutAction() {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    const { error } = await supabase.auth.signOut(); // revokes the refresh token and clears the session cookies
    if (error) console.error("[auth:logout]", error.code || "error");
  }
  (await cookies()).delete(SESSION_ONLY_COOKIE);
  return { ok: true };
}

export async function updateProfileAction(input) {
  if (!isSupabaseConfigured()) return notConfigured();
  const supabase = await createClient();
  return updateOwnProfile({ supabase, input: input || {} });
}

/** Admin-only: invite a supervisor (worker) or admin. The browser never supplies service-role access. */
export async function provisionAccountAction(input) {
  if (!isSupabaseConfigured() || !isAdminClientConfigured()) return notConfigured();
  const caller = await requirePermission("users.provision_supervisor");
  if (!caller) return { ok: false, code: "forbidden", message: messageFor("forbidden") };
  const supabase = await createClient();
  return provisionPrivilegedAccount({ supabase, admin: createAdminClient(), input: input || {}, siteUrl: await siteUrl() });
}

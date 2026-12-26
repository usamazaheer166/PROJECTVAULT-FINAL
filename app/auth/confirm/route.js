import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { sanitizeNext } from "@/lib/auth/redirects";

const OTP_TYPES = new Set(["signup", "invite", "magiclink", "recovery", "email_change", "email"]);

/**
 * Landing route for e-mail links (confirmation, recovery, invite).
 * Supports both the PKCE `?code=` redirect and the `?token_hash=&type=` template format.
 */
export async function GET(request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  let next = sanitizeNext(searchParams.get("next"));
  const isRecovery = type === "recovery" || type === "invite" || next === "/reset-password";
  const failTo = (reason) => NextResponse.redirect(new URL(`${isRecovery ? "/forgot-password" : "/login"}?error=${reason}`, origin));

  if (!isSupabaseConfigured()) return failTo("not_configured");
  const supabase = await createClient();

  let error = null;
  if (tokenHash && type && OTP_TYPES.has(type)) {
    ({ error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash }));
  } else if (code) {
    ({ error } = await supabase.auth.exchangeCodeForSession(code));
  } else {
    return failTo("link_expired");
  }
  if (error) return failTo("link_expired");

  if (type === "recovery" || type === "invite") next = "/reset-password";
  return NextResponse.redirect(new URL(next || "/login", origin));
}

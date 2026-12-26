/** Maps Supabase/GoTrue errors to safe, user-facing messages (no stack traces, no internals). */
export const MESSAGES = Object.freeze({
  invalid_credentials: "Incorrect email or password.",
  email_not_confirmed: "Please verify your email first. Check your inbox for the confirmation link.",
  suspended: "This account is suspended. Contact the FYP office.",
  deactivated: "This account has been deactivated. Contact the FYP office.",
  pending: "This account is awaiting approval. Contact the FYP office.",
  missing_profile: "We couldn't load your profile. Contact the FYP office.",
  rate_limited: "Too many attempts. Please wait a few minutes and try again.",
  weak_password: "That password is too weak. Choose a stronger one.",
  same_password: "Choose a password different from your current one.",
  session_expired: "Your session has expired. Please sign in again.",
  link_expired: "This link is invalid or has expired. Request a new one.",
  department_invalid: "Choose a valid department.",
  registration_taken: "This registration number is already registered. Contact the FYP office if this is a mistake.",
  not_configured: "Authentication isn't configured on this server yet.",
  network: "We couldn't reach the authentication service. Check your connection and try again.",
  forbidden: "You don't have permission to do that.",
  generic: "Something went wrong. Please try again.",
});

export function messageFor(code) {
  return MESSAGES[code] || MESSAGES.generic;
}

/** Translate a Supabase auth error object into one of our codes. */
export function codeFromAuthError(error) {
  if (!error) return null;
  const code = error.code || "";
  const msg = String(error.message || "").toLowerCase();
  const status = error.status;
  if (code === "invalid_credentials" || msg.includes("invalid login credentials")) return "invalid_credentials";
  if (code === "email_not_confirmed" || msg.includes("email not confirmed")) return "email_not_confirmed";
  if (code === "over_request_rate_limit" || code === "over_email_send_rate_limit" || status === 429) return "rate_limited";
  if (code === "weak_password") return "weak_password";
  if (code === "same_password") return "same_password";
  if (code === "user_banned") return "suspended";
  if (code === "session_expired" || code === "session_not_found" || code === "refresh_token_not_found") return "session_expired";
  if (code === "otp_expired" || code === "flow_state_expired" || code === "flow_state_not_found" || code === "bad_code_verifier") return "link_expired";
  if (error.name === "AuthRetryableFetchError" || msg.includes("fetch failed") || msg.includes("network")) return "network";
  return "generic";
}

export function codeFromAccountStatus(status) {
  if (status === "suspended") return "suspended";
  if (status === "deactivated") return "deactivated";
  if (status === "pending") return "pending";
  return null;
}

/**
 * Single source of truth for e-mail shape checks (UI, auth Server Actions and API validation).
 * Stricter than the old /^[^\s@]+@[^\s@]+\.[^\s@]+$/ (BUG-010): rejects empty domain labels ("a@b..com"), leading/trailing
 * dots or hyphens in labels, consecutive dots in the local part, and single-letter TLDs. Supabase Auth remains the final
 * authority on deliverability; this is a shape check only.
 */
export const EMAIL_RE = /^(?!\.)(?!.*\.\.)[A-Za-z0-9._%+'-]{1,64}(?<!\.)@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}$/;
export const isValidEmail = (value) => typeof value === "string" && value.length <= 320 && EMAIL_RE.test(value.trim());

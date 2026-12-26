/** Validation shared by client forms and server actions (the server result is authoritative). */
export { EMAIL_RE } from "@/lib/email";
import { EMAIL_RE } from "@/lib/email";
export const REGISTRATION_RE = /^[A-Za-z0-9][A-Za-z0-9\-/]{2,31}$/;
export const PHONE_RE = /^\+?[0-9][0-9\s\-()]{6,22}$/;
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72; // bcrypt input limit

export const normalizeEmail = (v) => String(v ?? "").trim().toLowerCase();
const text = (v) => String(v ?? "");

export function validateEmail(v) {
  const e = normalizeEmail(v);
  if (!e || e.length > 254 || !EMAIL_RE.test(e)) return "Enter a valid email address.";
  return null;
}

export function validatePassword(v) {
  const p = text(v);
  if (p.length < PASSWORD_MIN || !/\d/.test(p) || !/[A-Za-z]/.test(p)) return "Use at least 8 characters with letters and a number.";
  if (p.length > PASSWORD_MAX) return "Password must be 72 characters or fewer.";
  return null;
}

export function validateFullName(v) {
  const n = text(v).trim();
  if (n.length < 3) return "Enter your full name.";
  if (n.length > 200) return "Name must be 200 characters or fewer.";
  return null;
}

export function validateRegistrationNumber(v, { required = false } = {}) {
  const r = text(v).trim();
  if (!r) return required ? "Enter your registration number." : null;
  return REGISTRATION_RE.test(r) ? null : "Use 3-32 letters, numbers, dashes or slashes.";
}

export function validatePhone(v) {
  const p = text(v).trim();
  if (!p) return null;
  return PHONE_RE.test(p) ? null : "Enter a valid phone number.";
}

export function validateRegistration(input) {
  const e = {};
  const fullName = validateFullName(input.fullName); if (fullName) e.fullName = fullName;
  const email = validateEmail(input.email); if (email) e.email = email;
  if (!text(input.department) || !UUID_RE.test(text(input.department))) e.department = "Choose your department.";
  const reg = validateRegistrationNumber(input.registrationNumber); if (reg) e.registrationNumber = reg;
  const pw = validatePassword(input.password); if (pw) e.password = pw;
  if (!text(input.confirmPassword) || input.confirmPassword !== input.password) e.confirmPassword = "Passwords don't match.";
  return e;
}

export function validateLogin(input) {
  const e = {};
  if (validateEmail(input.email)) e.email = "Enter the email you registered with.";
  if (!text(input.password)) e.password = "Enter your password.";
  else if (text(input.password).length > 1024) e.password = "Enter your password.";
  return e;
}

export function validatePasswordReset(input) {
  const e = {};
  const pw = validatePassword(input.password); if (pw) e.password = pw;
  if (!text(input.confirmPassword) || input.confirmPassword !== input.password) e.confirmPassword = "Passwords don't match.";
  return e;
}

export function validateProfileUpdate(input) {
  const e = {};
  const n = validateFullName(input.fullName); if (n) e.fullName = n;
  const p = validatePhone(input.phone); if (p) e.phone = p;
  return e;
}

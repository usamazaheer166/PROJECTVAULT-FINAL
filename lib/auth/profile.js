import { ROLE_DISPLAY } from "@/lib/auth/roles";

export const PROFILE_COLUMNS =
  "id, full_name, email, role, account_status, registration_number, phone, avatar_url, department:departments(id, department_name, department_code)";

/** Raw DB row -> normalized, serializable profile (no secrets; safe to pass to client components). */
export function normalizeProfile(row) {
  if (!row) return null;
  const dept = Array.isArray(row.department) ? row.department[0] : row.department;
  return {
    id: row.id,
    fullName: row.full_name || "",
    email: row.email,
    role: row.role,
    roleLabel: ROLE_DISPLAY[row.role] || "User",
    accountStatus: row.account_status,
    registrationNumber: row.registration_number || null,
    phone: row.phone || null,
    avatarUrl: row.avatar_url || null,
    department: dept ? { id: dept.id, name: dept.department_name, code: dept.department_code } : null,
  };
}

/** Shape expected by the existing DashboardNavbar/DashboardSidebar (`user.name`, `user.department`). */
export function toViewer(profile) {
  if (!profile) return null;
  return {
    id: profile.id,
    name: profile.fullName || profile.email,
    email: profile.email,
    department: profile.department?.name || "",
    role: profile.role,
    roleLabel: profile.roleLabel,
    accountStatus: profile.accountStatus,
    registrationNumber: profile.registrationNumber,
    phone: profile.phone,
  };
}

/** RLS-scoped read of the caller's own profile. Returns null when absent. */
export async function fetchOwnProfile(supabase, userId) {
  const { data, error } = await supabase.from("profiles").select(PROFILE_COLUMNS).eq("id", userId).maybeSingle();
  if (error) throw error;
  return normalizeProfile(data);
}

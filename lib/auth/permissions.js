import { ROLES, roleForPath } from "@/lib/auth/roles";

/**
 * Coarse application permissions per role. Row-level rules (e.g. "own team only")
 * remain enforced by Postgres RLS; these gate routes and server operations.
 */
export const PERMISSIONS = Object.freeze({
  "dashboard.admin": [ROLES.ADMIN],
  "dashboard.supervisor": [ROLES.WORKER],
  "dashboard.student": [ROLES.USER],
  "users.provision_supervisor": [ROLES.ADMIN],
  "users.manage": [ROLES.ADMIN],
  "projects.review_assigned": [ROLES.WORKER, ROLES.ADMIN],
  "projects.submit_own": [ROLES.USER],
  "profile.update_own": [ROLES.ADMIN, ROLES.WORKER, ROLES.USER],
});

export function hasPermission(role, permission) {
  return Boolean(PERMISSIONS[permission]?.includes(role));
}

/** Paths that never require a session. Everything under a role segment is protected. */
export const AUTH_PAGES = Object.freeze(["/login", "/register", "/forgot-password"]);
export const PROTECTED_PREFIXES = Object.freeze(["/student", "/supervisor", "/admin"]);

export function isProtectedPath(pathname) {
  return PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export function isAuthPage(pathname) {
  return AUTH_PAGES.includes(pathname);
}

/** May `role` open `pathname`? Non-protected paths are open to everyone. */
export function canAccessPath(role, pathname) {
  if (!isProtectedPath(pathname)) return true;
  return roleForPath(pathname) !== null && Object.entries({ admin: "admin", worker: "supervisor", user: "student" }).some(
    ([r, seg]) => r === role && (pathname === `/${seg}` || pathname.startsWith(`/${seg}/`))
  );
}

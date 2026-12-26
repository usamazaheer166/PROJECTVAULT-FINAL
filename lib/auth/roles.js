/** Canonical database roles. Authorization decisions use ONLY these values. */
export const ROLES = Object.freeze({ ADMIN: "admin", WORKER: "worker", USER: "user" });
export const ALL_ROLES = Object.freeze([ROLES.ADMIN, ROLES.WORKER, ROLES.USER]);

/** Display labels (UI only). */
export const ROLE_DISPLAY = Object.freeze({ admin: "Admin", worker: "Supervisor", user: "Student" });

/** DB role -> URL segment used by the existing frontend routes. */
export const ROLE_SEGMENT = Object.freeze({ admin: "admin", worker: "supervisor", user: "student" });

/** DB role -> dashboard path (actual routes from the frontend). */
export const DASHBOARD_PATH = Object.freeze({
  admin: "/admin/dashboard",
  worker: "/supervisor/dashboard",
  user: "/student/dashboard",
});

/** DB role -> navigation role key used by lib/navigation.js. */
export const NAV_ROLE = Object.freeze({ admin: "admin", worker: "supervisor", user: "student" });

export const ACCOUNT_STATUSES = Object.freeze(["active", "pending", "suspended", "deactivated"]);

export function isValidRole(role) {
  return ALL_ROLES.includes(role);
}

export function dashboardFor(role) {
  return DASHBOARD_PATH[role] || null;
}

/** Which role owns a protected URL segment, or null for non-protected paths. */
export function roleForPath(pathname) {
  const segment = String(pathname || "").split("?")[0].split("/")[1];
  return Object.keys(ROLE_SEGMENT).find((role) => ROLE_SEGMENT[role] === segment) || null;
}

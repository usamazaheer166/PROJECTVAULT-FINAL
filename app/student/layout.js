import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { requireRole } from "@/lib/auth/session";
import { toViewer } from "@/lib/auth/profile";
import { ROLES } from "@/lib/auth/roles";

export const metadata = { title: { default: "Student dashboard", template: "%s · ProjectVault" } };

// Server-side role gate (in addition to proxy.js). Wrong role -> redirected to its own dashboard.
export default async function StudentLayout({ children }) {
  const profile = await requireRole(ROLES.USER);
  return <DashboardLayout role="student" user={toViewer(profile)}>{children}</DashboardLayout>;
}

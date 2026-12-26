import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { requireRole } from "@/lib/auth/session";
import { toViewer } from "@/lib/auth/profile";
import { ROLES } from "@/lib/auth/roles";

export const metadata = { title: { default: "Admin dashboard", template: "%s · ProjectVault" } };

// Server-side role gate (in addition to proxy.js). Wrong role -> redirected to its own dashboard.
export default async function AdminLayout({ children }) {
  const profile = await requireRole(ROLES.ADMIN);
  return <DashboardLayout role="admin" user={toViewer(profile)}>{children}</DashboardLayout>;
}

"use client";

import { Suspense, useState } from "react";
import { DashboardSidebar } from "@/components/dashboard/DashboardSidebar";
import { ViewerProvider } from "@/components/auth/ViewerContext";
import { DashboardNavbar } from "@/components/dashboard/DashboardNavbar";
import { WorkspaceGate, WorkspaceProvider } from "@/components/workspace/WorkspaceProvider";
import { LoadingSkeleton } from "@/components/ui/States";
import { AiChatbot } from "@/components/ai/AiChatbot";

/**
 * Shell for every role dashboard: sticky sidebar on desktop, drawer on mobile,
 * top bar, and the routed page content (animated by the segment template.js).
 * `user` is the real, server-verified viewer (see lib/auth/profile.js toViewer); the segment layouts enforce the role.
 */
export function DashboardLayout({ role, user, children }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  return (
    <ViewerProvider viewer={user}>
    <WorkspaceProvider>
    <div className="relative min-h-screen bg-board">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_60%_45%_at_75%_0%,rgb(34_211_197/0.14),transparent_70%),radial-gradient(ellipse_40%_40%_at_0%_100%,rgb(14_116_144/0.14),transparent_70%)]" />
      <a href="#dashboard-main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[90] focus:rounded-lg focus:bg-electric focus:px-4 focus:py-2">
        Skip to content
      </a>
      <div className="relative flex">
        <DashboardSidebar role={role} user={user} open={drawerOpen} onClose={() => setDrawerOpen(false)} />
        <div className="flex min-w-0 flex-1 flex-col">
          <DashboardNavbar role={role} user={user} onOpenMenu={() => setDrawerOpen(true)} />
          <main id="dashboard-main" className="flex-1 px-4 pb-12 pt-6 sm:px-6 lg:px-8">
            <div className="mx-auto w-full max-w-[1400px]">
              <Suspense fallback={<LoadingSkeleton />}>
                <WorkspaceGate>{children}</WorkspaceGate>
              </Suspense>
            </div>
          </main>
        </div>
      </div>
      <AiChatbot role={role} user={user} />
    </div>
    </WorkspaceProvider>
    </ViewerProvider>
  );
}

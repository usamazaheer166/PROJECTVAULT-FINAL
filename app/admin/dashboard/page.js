"use client";

import { BriefcaseBusiness, CircleCheck, FolderKanban, GraduationCap, Hourglass, PackageCheck, XCircle } from "lucide-react";
import { WelcomeBanner } from "@/components/dashboard/WelcomeBanner";
import { ActivityTimeline, AnalyticsCard, DataTable, PanelLink, StatCard, StatGrid } from "@/components/dashboard/Widgets";
import { AreaChart, DonutChart } from "@/components/charts/Charts";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Button } from "@/components/ui/Button";
import { useData } from "@/components/workspace/WorkspaceProvider";
import { activitySeries } from "@/lib/adapters";
import { formatDate } from "@/lib/utils";

export default function AdminDashboard() {
  const { countBy, getActivities, getCurrentUser, getProjects, getUsers, getSubmissionsAll, currentSession } = useData();
  const me = getCurrentUser();
  const projects = getProjects();
  const series = activitySeries(getSubmissionsAll());
  const c = countBy(projects, "status");
  const students = getUsers("student");
  const recent = [...students].sort((a, b) => String(b.joinedAt).localeCompare(String(a.joinedAt))).slice(0, 5);

  return (
    <div className="space-y-6">
      <WelcomeBanner name={me.name} subtitle={[me.designation, me.department].filter(Boolean).join(" · ") || "Administrator"} details={[{ label: "Session", value: currentSession?.session_name || "No current session" }, { label: "Proposals in queue", value: c.pending || 0 }]}>
        <Button href="/admin/projects" magnetic>Review proposals</Button>
      </WelcomeBanner>

      <StatGrid>
        <StatCard label="Total students" value={students.length} icon={GraduationCap} hint="Registered accounts" />
        <StatCard label="Total supervisors" value={getUsers("supervisor").length} icon={BriefcaseBusiness} hint="Faculty accounts" />
        <StatCard label="Total projects" value={projects.length} icon={FolderKanban} hint="All proposals and projects" />
        <StatCard label="Pending proposals" value={c.pending || 0} icon={Hourglass} hint="Awaiting review" />
      </StatGrid>
      <StatGrid cols={3}>
        <StatCard label="Approved projects" value={(c.approved || 0) + (c.in_progress || 0)} icon={CircleCheck} hint="Approved or in progress" />
        <StatCard label="Rejected proposals" value={c.rejected || 0} icon={XCircle} hint="All time" />
        <StatCard label="Completed projects" value={c.completed || 0} icon={PackageCheck} hint="Final evaluation done" />
      </StatGrid>

      <div className="grid gap-6 xl:grid-cols-3">
        <AnalyticsCard className="xl:col-span-2" title="Project activity" description="Submissions and supervisor reviews per month">
          <AreaChart labels={series.labels} series={[{ name: "Submissions", data: series.submissions }, { name: "Reviews", data: series.reviews }]} ariaLabel="Project activity by month" />
        </AnalyticsCard>
        <AnalyticsCard title="Project status distribution">
          <DonutChart
            centerValue={projects.length}
            centerLabel="projects"
            segments={[
              { label: "In progress", value: c.in_progress || 0, color: "#7C3AED" },
              { label: "Approved", value: c.approved || 0, color: "#A78BFA" },
              { label: "Completed", value: c.completed || 0, color: "#22D3EE" },
              { label: "Pending or revising", value: (c.pending || 0) + (c.changes_requested || 0), color: "#F5B544" },
              { label: "Draft or cancelled", value: (c.draft || 0) + (c.cancelled || 0), color: "#64748B" },
              { label: "Rejected", value: c.rejected || 0, color: "#FB7185" },
            ]}
          />
        </AnalyticsCard>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <AnalyticsCard className="xl:col-span-2" title="Recent registrations" action={<PanelLink href="/admin/users" />}>
          <DataTable
            caption="Recent registrations"
            rows={recent}
            columns={[
              { key: "name", header: "Name", render: (u) => <span className="font-semibold">{u.name}</span> },
              { key: "regNo", header: "Reg. no", render: (u) => <span className="text-mist">{u.regNo || "—"}</span> },
              { key: "department", header: "Department", hideOnMobile: true, render: (u) => <span className="text-mist">{u.department || "—"}</span> },
              { key: "joined", header: "Joined", render: (u) => <span className="text-mist">{formatDate(u.joinedAt)}</span> },
              { key: "status", header: "Status", render: (u) => <StatusBadge status={u.status} /> },
            ]}
          />
        </AnalyticsCard>
        <AnalyticsCard title="Recent activity" action={<PanelLink href="/admin/monitoring" />}>
          <ActivityTimeline items={getActivities().slice(0, 5)} />
        </AnalyticsCard>
      </div>
    </div>
  );
}

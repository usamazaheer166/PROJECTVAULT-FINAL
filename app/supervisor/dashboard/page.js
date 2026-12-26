"use client";

import { FolderKanban, Hourglass, Inbox, Users } from "lucide-react";
import { WelcomeBanner } from "@/components/dashboard/WelcomeBanner";
import { ActivityTimeline, AnalyticsCard, PanelLink, StatCard, StatGrid } from "@/components/dashboard/Widgets";
import { SubmissionsTable } from "@/components/dashboard/views/Lists";
import { AreaChart, RadialGauge } from "@/components/charts/Charts";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Button } from "@/components/ui/Button";
import { useData } from "@/components/workspace/WorkspaceProvider";
import { activitySeries } from "@/lib/adapters";

export default function SupervisorDashboard() {
  const { getActivities, getCurrentUser, getProjectsForSupervisor, getSubmissions, getTeam } = useData();
  const me = getCurrentUser();
  const projects = getProjectsForSupervisor(me.id);
  const ids = projects.map((p) => p.id);
  const students = new Set(projects.flatMap((p) => getTeam(p.teamId)?.memberIds || []));
  const submissions = getSubmissions(ids);
  const pendingReviews = submissions.filter((s) => s.status === "under_review");
  const pendingProposals = projects.filter((p) => p.status === "pending");
  const reviewed = submissions.filter((s) => s.status !== "under_review").length;
  const series = activitySeries(submissions);
  const active = projects.filter((p) => ["in_progress", "approved", "completed"].includes(p.status));

  return (
    <div className="space-y-6">
      <WelcomeBanner name={me.name} subtitle={[me.designation, me.department].filter(Boolean).join(", ") || "Supervisor"} details={[{ label: "Expertise", value: me.expertise.join(", ") || "Not set" }, { label: "Capacity", value: me.capacity != null ? `${active.length} of ${me.capacity} teams` : `${active.length} active teams` }]}>
        <Button href="/supervisor/submissions" magnetic>Review submissions</Button>
      </WelcomeBanner>

      <StatGrid>
        <StatCard label="Assigned projects" value={projects.length} icon={FolderKanban} hint="Including proposals" />
        <StatCard label="Assigned students" value={students.size} icon={Users} hint="Across all teams" />
        <StatCard label="Pending proposals" value={pendingProposals.length} icon={Hourglass} hint="Need your decision" />
        <StatCard label="Pending milestone reviews" value={pendingReviews.length} icon={Inbox} hint="Submitted work to review" />
      </StatGrid>

      <div className="grid gap-6 xl:grid-cols-3">
        <AnalyticsCard className="xl:col-span-2" title="Review activity" description="Submissions and reviews on your projects, last 10 months">
          <AreaChart labels={series.labels} series={[{ name: "Submissions", data: series.submissions }, { name: "Reviews", data: series.reviews }]} ariaLabel="Submissions and reviews by month" />
        </AnalyticsCard>
        <AnalyticsCard title="Review turnaround" description="Your submissions already reviewed">
          <RadialGauge value={Math.round((reviewed / (submissions.length || 1)) * 100)} label="Reviewed" sublabel={`${reviewed} of ${submissions.length} submissions`} />
          <ul className="mt-6 space-y-4">
            {active.map((p) => <li key={p.id}><ProgressBar value={p.progress} label={p.title.split(":")[0]} size="sm" /></li>)}
          </ul>
        </AnalyticsCard>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <AnalyticsCard className="xl:col-span-2" title="Recent submissions" action={<PanelLink href="/supervisor/submissions" />}>
          <SubmissionsTable submissions={submissions.slice(0, 4)} />
        </AnalyticsCard>
        <AnalyticsCard title="Recent activity">
          <ActivityTimeline items={getActivities(ids).slice(0, 5)} />
        </AnalyticsCard>
      </div>
    </div>
  );
}

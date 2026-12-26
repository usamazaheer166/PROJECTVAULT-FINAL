"use client";

import { useState } from "react";
import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { AnalyticsCard, DataTable, PageHeader } from "@/components/dashboard/Widgets";
import { SubmissionsTable } from "@/components/dashboard/views/Lists";
import { BarChart } from "@/components/charts/Charts";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Tabs } from "@/components/ui/Controls";
import { useData } from "@/components/workspace/WorkspaceProvider";
import { activitySeries } from "@/lib/adapters";

export default function AdminMonitoring() {
  const { getAllMilestones, getMilestones, getProjects, getSubmissionsAll, getTeam } = useData();
  const series = activitySeries(getSubmissionsAll(), new Date(), 6);
  const active = getProjects().filter((p) => ["in_progress", "approved", "completed"].includes(p.status));
  const [view, setView] = useState("all");
  const rows = active.filter((p) => view === "all" || (view === "delayed" ? p.delayed || getMilestones(p.id).some((m) => m.status === "overdue") : !p.delayed));
  const delayed = active.filter((p) => p.delayed);
  const allMilestones = getAllMilestones().filter((m) => active.some((p) => p.id === m.projectId));
  const completedMilestones = allMilestones.filter((m) => m.status === "completed").length;

  return (
    <div className="space-y-6">
      <PageHeader title="Monitoring" description="Progress, milestone completion and delays across all active projects." />
      {delayed.length > 0 && (
        <div role="status" className="flex items-start gap-3 rounded-2xl border border-danger/30 bg-danger/[0.06] p-4">
          <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-danger" aria-hidden="true" />
          <p className="text-sm">
            <span className="font-semibold">{delayed.length} project{delayed.length > 1 ? "s are" : " is"} behind schedule: </span>
            {delayed.map((p, i) => (
              <span key={p.id}>
                {i > 0 && ", "}
                <Link href={`/admin/projects/${p.id}`} className="text-glow underline-offset-2 hover:underline">{p.title.split(":")[0]}</Link>
              </span>
            ))}
          </p>
        </div>
      )}
      <div className="grid gap-6 xl:grid-cols-3">
        <AnalyticsCard className="xl:col-span-2" title="Project progress" action={<Tabs tabs={[{ value: "all", label: "All" }, { value: "on-track", label: "On track" }, { value: "delayed", label: "Delayed" }]} value={view} onChange={setView} layoutId="monitor-view" />}>
          <DataTable
            caption="Project progress"
            rows={rows}
            columns={[
              { key: "title", header: "Project", render: (p) => <Link href={`/admin/projects/${p.id}`} className="font-semibold hover:text-aqua">{p.title.split(":")[0]}</Link> },
              { key: "team", header: "Team", render: (p) => <span className="text-mist">{getTeam(p.teamId)?.name}</span> },
              { key: "milestones", header: "Milestones", render: (p) => { const ms = getMilestones(p.id); return <span className="tabular-nums text-mist">{ms.filter((m) => m.status === "completed").length}/{ms.length}</span>; } },
              { key: "progress", header: "Progress", className: "w-44", render: (p) => <ProgressBar value={p.progress} size="sm" label={`${p.progress}%`} showValue={false} className="min-w-28" /> },
              { key: "health", header: "Health", render: (p) => (p.delayed ? <StatusBadge status="delayed" label="Delayed" /> : <StatusBadge status="approved" label="On track" />) },
            ]}
          />
        </AnalyticsCard>
        <AnalyticsCard title="Milestone completion" description={`${completedMilestones} of ${allMilestones.length} milestones complete`}>
          <ProgressBar value={Math.round((completedMilestones / (allMilestones.length || 1)) * 100)} label="Department-wide" />
          <div className="mt-6">
            <p className="mb-3 text-xs text-mist">Submissions per month</p>
            <BarChart labels={series.labels} data={series.submissions} height={180} ariaLabel="Submissions per month, last six months" />
          </div>
        </AnalyticsCard>
      </div>
      <AnalyticsCard title="Submission history">
        <SubmissionsTable submissions={getSubmissionsAll()} />
      </AnalyticsCard>
    </div>
  );
}

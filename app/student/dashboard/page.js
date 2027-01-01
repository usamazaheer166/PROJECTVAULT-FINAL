"use client";

import { useState } from "react";
import { Award, CalendarClock, CircleCheck, FolderKanban, Hourglass, ListChecks } from "lucide-react";
import { WelcomeBanner } from "@/components/dashboard/WelcomeBanner";
import { ActivityTimeline, AnalyticsCard, PanelLink, StatCard, StatGrid } from "@/components/dashboard/Widgets";
import { FeedbackList } from "@/components/dashboard/views/Lists";
import { LifecycleReadiness } from "@/components/dashboard/LifecycleReadiness";
import { FypReportModal } from "@/components/dashboard/FypReportModal";
import { AreaChart, BarChart, RadialGauge } from "@/components/charts/Charts";
import { Button } from "@/components/ui/Button";
import { useData } from "@/components/workspace/WorkspaceProvider";
import { progressSeries } from "@/lib/adapters";
import { formatDate } from "@/lib/utils";

export default function StudentDashboard() {
  const { getActivities, getCurrentUser, getEvaluations, getFeedback, getMilestones, getProjectsForStudent, getTeamForStudent, getTeamMembers, getUser, evaluationTotal, currentSession } = useData();
  const [reportOpen, setReportOpen] = useState(false);
  const me = getCurrentUser();
  const projects = getProjectsForStudent(me.id);
  const ids = projects.map((p) => p.id);
  const active = projects.find((p) => ["in_progress", "approved", "completed"].includes(p.status)) || projects[0];
  const milestones = active ? getMilestones(active.id) : [];
  const series = progressSeries(milestones);
  const completed = milestones.filter((m) => m.status === "completed").length;
  const next = milestones.find((m) => m.status !== "completed");
  const team = getTeamForStudent(me.id);
  const members = team ? getTeamMembers(team) : [];
  const supervisor = getUser(active?.supervisorId);
  const evals = active ? getEvaluations([active.id]) : [];
  const releasedFinal = evals.find((e) => e.type === "final" && e.released) || evals.find((e) => e.released) || null;

  return (
    <div className="space-y-6">
      <WelcomeBanner
        name={me.name}
        subtitle={active ? `Working on ${active.title.split(":")[0]}` : "Start by creating a team and a proposal."}
        details={[
          { label: "Reg. no", value: me.regNo || "—" },
          { label: "Department", value: me.department || "—" },
          { label: "Team", value: team?.name || "None yet" },
          { label: "Supervisor", value: supervisor?.name || "Not assigned" },
        ]}
      >
        <div className="flex flex-wrap gap-2">
          <Button href="/student/submissions" magnetic>Submit milestone work</Button>
          {active && (
            <Button variant="secondary" onClick={() => setReportOpen(true)}>
              <Award className="h-4 w-4" aria-hidden="true" /> Official Report
            </Button>
          )}
        </div>
      </WelcomeBanner>

      <LifecycleReadiness team={team} project={active} milestones={milestones} releasedEvaluation={releasedFinal} />

      <StatGrid cols={5}>
        <StatCard label="Total projects" value={projects.length} icon={FolderKanban} hint="Including earlier proposals" />
        <StatCard label="Approved projects" value={projects.filter((p) => ["approved", "in_progress", "completed"].includes(p.status)).length} icon={CircleCheck} hint="Cleared by the FYP office" />
        <StatCard label="Pending proposals" value={projects.filter((p) => ["pending", "changes_requested"].includes(p.status)).length} icon={Hourglass} hint="Awaiting a decision or revision" />
        <StatCard label="Completed milestones" value={completed} icon={ListChecks} trend={`${Math.round((completed / (milestones.length || 1)) * 100)}%`} hint="of the plan" />
        <StatCard label="Pending milestones" value={milestones.length - completed} icon={CalendarClock} hint={next ? `Next: ${formatDate(next.dueDate, true)}` : "All done"} />
      </StatGrid>

      <div className="grid gap-6 xl:grid-cols-3">
        <AnalyticsCard className="xl:col-span-2" title="Project progress" description="Cumulative completion against the department plan" action={active && <PanelLink href={`/student/projects/${active.id}`}>Open project</PanelLink>}>
          <AreaChart labels={series.labels} series={[{ name: "Actual", data: series.actual }, { name: "Planned", data: series.planned }]} max={100} ariaLabel="Actual versus planned progress by month" />
        </AnalyticsCard>
        <AnalyticsCard title="Overall completion" description={active?.title.split(":")[0]}>
          <RadialGauge value={active?.progress || 0} label="Project completion" sublabel="weighted by milestone" />
          <div className="mt-6 rounded-xl border border-line bg-deep/50 p-4">
            <p className="text-xs text-mist">{releasedFinal ? "Final released grade" : "Next milestone"}</p>
            {releasedFinal ? (
              <p className="mt-1 font-display text-lg font-bold text-aqua">{evaluationTotal(releasedFinal)}/{releasedFinal.outOf || 100}</p>
            ) : (
              <>
                <p className="mt-1 text-sm font-semibold">{next?.title || "No upcoming milestones"}</p>
                {next && <p className="mt-0.5 text-xs text-glow">Due {formatDate(next.dueDate)}</p>}
              </>
            )}
          </div>
        </AnalyticsCard>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <AnalyticsCard title="Milestone weights" description="Share of final marks per milestone">
          <BarChart labels={milestones.map((_, i) => `M${i + 1}`)} data={milestones.map((m) => m.weight)} suffix="%" ariaLabel="Milestone weights" />
        </AnalyticsCard>
        <AnalyticsCard title="Recent activity" action={<PanelLink href="/student/submissions" />}>
          <ActivityTimeline items={getActivities(ids).slice(0, 4)} />
        </AnalyticsCard>
        <AnalyticsCard title="Latest feedback" action={<PanelLink href="/student/feedback" />}>
          <FeedbackList items={getFeedback(ids).slice(0, 2)} showProject={false} />
        </AnalyticsCard>
      </div>

      <FypReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        project={active}
        team={team}
        members={members}
        supervisor={supervisor}
        milestones={milestones}
        evaluation={releasedFinal}
        evaluationTotal={evaluationTotal}
        departmentName={me.department}
        sessionName={currentSession?.session_name}
      />
    </div>
  );
}

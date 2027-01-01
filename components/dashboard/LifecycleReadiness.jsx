"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, Circle } from "lucide-react";
import { AnalyticsCard } from "@/components/dashboard/Widgets";
import { cn } from "@/lib/utils";

/**
 * Interactive 6-stage FYP Lifecycle Readiness Tracker computed 100% from real database state.
 */
export function LifecycleReadiness({ team, project, milestones = [], releasedEvaluation }) {
  const doneMs = milestones.filter((m) => m.status === "completed").length;
  const allMsDone = milestones.length > 0 && doneMs === milestones.length;

  const stages = [
    { label: "Team formed", done: Boolean(team), href: "/student/team", hint: team ? team.name : "Create or join a team" },
    { label: "Proposal approved", done: ["approved", "in_progress", "completed"].includes(project?.status), href: project ? `/student/projects/${project.id}` : "/student/projects/new", hint: project ? project.status.replace(/_/g, " ") : "Submit your FYP proposal" },
    { label: "Supervisor assigned", done: Boolean(project?.supervisorId), href: project ? `/student/projects/${project.id}` : "/student/projects", hint: project?.supervisorId ? "Faculty assigned" : "Awaiting FYP office" },
    { label: "Milestones completed", done: allMsDone, href: "/student/milestones", hint: milestones.length ? `${doneMs} of ${milestones.length} complete` : "No milestones yet" },
    { label: "Final grade released", done: Boolean(releasedEvaluation), href: project ? `/student/projects/${project.id}` : "/student/projects", hint: releasedEvaluation ? `${releasedEvaluation.total}/${releasedEvaluation.outOf}` : "Pending supervisor release" },
    { label: "Project completed", done: project?.status === "completed", href: project ? `/student/projects/${project.id}` : "/student/projects", hint: project?.status === "completed" ? "All done!" : "Final sign-off" },
  ];

  const completedCount = stages.filter((s) => s.done).length;
  const nextStage = stages.find((s) => !s.done);

  return (
    <AnalyticsCard
      title="FYP lifecycle readiness"
      description={`${completedCount} of ${stages.length} university milestones achieved`}
      action={
        nextStage ? (
          <Link href={nextStage.href} className="inline-flex items-center gap-1 text-xs font-semibold text-glow hover:text-aqua">
            Next: {nextStage.label} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        ) : (
          <span className="text-xs font-semibold text-success">100% FYP Complete</span>
        )
      }
    >
      <ol className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {stages.map((s) => (
          <li key={s.label}>
            <Link
              href={s.href}
              className={cn(
                "flex h-full flex-col justify-between rounded-xl border p-3 transition-colors",
                s.done
                  ? "border-success/35 bg-success/[0.08] hover:border-success/60"
                  : "border-line bg-deep/55 hover:border-line-strong"
              )}
            >
              <div className="flex items-center gap-2">
                {s.done ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
                ) : (
                  <Circle className="h-4 w-4 shrink-0 text-mist/60" aria-hidden="true" />
                )}
                <span className={cn("text-xs font-semibold", s.done ? "text-frost" : "text-mist")}>{s.label}</span>
              </div>
              <p className="mt-2 truncate text-[11px] text-mist">{s.hint}</p>
            </Link>
          </li>
        ))}
      </ol>
    </AnalyticsCard>
  );
}

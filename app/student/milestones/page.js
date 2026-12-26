"use client";

import { useState } from "react";
import { AnalyticsCard, PageHeader } from "@/components/dashboard/Widgets";
import { MilestoneList } from "@/components/dashboard/views/Lists";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Tabs } from "@/components/ui/Controls";
import { useData } from "@/components/workspace/WorkspaceProvider";
import { formatDate } from "@/lib/utils";

const FILTERS = [
  { value: "all", label: "All" },
  { value: "open", label: "Open" },
  { value: "completed", label: "Completed" },
];

export default function StudentMilestones() {
  const { getCurrentUser, getMilestones, getProjectsForStudent } = useData();
  const mine = getProjectsForStudent(getCurrentUser().id);
  const project =
    mine.find((p) => p.status === "in_progress") ||
    mine.find((p) => p.status === "approved") ||
    mine.find((p) => p.status === "completed");
  const all = project ? getMilestones(project.id) : [];
  const [filter, setFilter] = useState("all");
  const shown = all.filter((m) => filter === "all" || (filter === "completed" ? m.status === "completed" : m.status !== "completed"));
  const totalWeight = all.reduce((s, m) => s + m.weight, 0);
  const doneWeight = all.filter((m) => m.status === "completed").reduce((s, m) => s + m.weight, 0);
  // Weighted when weights are set (migration 033); otherwise plain completed/total.
  const earned = totalWeight > 0 ? Math.round((doneWeight / totalWeight) * 100) : all.length ? Math.round((all.filter((m) => m.status === "completed").length / all.length) * 100) : 0;

  return (
    <>
      <PageHeader title="Milestones" description={project ? project.title : "Milestones appear after your proposal is approved."} />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <AnalyticsCard title="Milestone plan" action={<Tabs tabs={FILTERS} value={filter} onChange={setFilter} layoutId="milestone-filter" />}>
          <MilestoneList milestones={shown} />
        </AnalyticsCard>
        <AnalyticsCard title="Completion" className="h-fit">
          <ProgressBar value={earned} label="Weighted completion" />
          <ul className="mt-6 space-y-4">
            {all.map((m) => (
              <li key={m.id}>
                <ProgressBar value={m.status === "completed" ? 100 : m.status === "submitted" ? 60 : m.completion} label={m.title} size="sm" />
                <p className="mt-1 text-[11px] text-mist">Due {formatDate(m.dueDate)}</p>
              </li>
            ))}
          </ul>
        </AnalyticsCard>
      </div>
    </>
  );
}

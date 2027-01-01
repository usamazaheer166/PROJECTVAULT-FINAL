"use client";

import { AnalyticsCard, PageHeader } from "@/components/dashboard/Widgets";
import { EvaluationForm, EvaluationTable } from "@/components/dashboard/views/Evaluation";
import { useData } from "@/components/workspace/WorkspaceProvider";

export default function SupervisorEvaluations() {
  const { getCurrentUser, getEvaluations, getProjectsForSupervisor } = useData();
  const projects = getProjectsForSupervisor(getCurrentUser().id).filter((p) => ["in_progress", "completed", "approved"].includes(p.status));
  const evaluations = getEvaluations(projects.map((p) => p.id));
  return (
    <div className="space-y-6">
      <PageHeader title="Evaluations" description="Mark projects against the department rubric." />
      <EvaluationForm projects={projects} evaluations={evaluations} />
      <AnalyticsCard title="Your evaluations">
        <EvaluationTable evaluations={evaluations} allowRelease />
      </AnalyticsCard>
    </div>
  );
}

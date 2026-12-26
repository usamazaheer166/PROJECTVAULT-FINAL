"use client";

import { useState } from "react";
import { AnalyticsCard, PageHeader, StatCard, StatGrid } from "@/components/dashboard/Widgets";
import { EvaluationTable } from "@/components/dashboard/views/Evaluation";
import { Tabs } from "@/components/ui/Controls";
import { ClipboardCheck, FilePen, Gauge } from "lucide-react";
import { useData } from "@/components/workspace/WorkspaceProvider";

export default function AdminEvaluations() {
  const { getEvaluations, evaluationTotal } = useData();
  const all = getEvaluations();
  const [status, setStatus] = useState("all");
  // The database has no draft state: an evaluation is either "recorded" (staff only) or "released" to the team.
  const released = all.filter((e) => e.status === "released");
  const finals = released.filter((e) => e.type === "final");
  const avg = finals.length ? Math.round(finals.reduce((s, e) => s + (evaluationTotal(e) / (e.outOf || 100)) * 100, 0) / finals.length) : 0;
  return (
    <div className="space-y-6">
      <PageHeader title="Evaluations" description="Marks and comments recorded by supervisors." />
      <StatGrid cols={3}>
        <StatCard label="Released evaluations" value={released.length} icon={ClipboardCheck} hint="Visible to teams" />
        <StatCard label="Recorded, not released" value={all.length - released.length} icon={FilePen} hint="Staff only until released" />
        <StatCard label="Average final mark" value={avg} suffix="/100" icon={Gauge} hint="Released final evaluations" />
      </StatGrid>
      <AnalyticsCard title="Evaluation records" action={<Tabs tabs={[{ value: "all", label: "All" }, { value: "released", label: "Released" }, { value: "recorded", label: "Recorded" }]} value={status} onChange={setStatus} layoutId="admin-eval" />}>
        <EvaluationTable evaluations={all.filter((e) => status === "all" || e.status === status)} />
      </AnalyticsCard>
    </div>
  );
}

"use client";

import { useState } from "react";
import { ClipboardCheck, Download, FilePen, Gauge } from "lucide-react";
import { AnalyticsCard, PageHeader, StatCard, StatGrid } from "@/components/dashboard/Widgets";
import { EvaluationTable } from "@/components/dashboard/views/Evaluation";
import { exportEvaluationsCsv } from "@/components/dashboard/FypReportModal";
import { Tabs } from "@/components/ui/Controls";
import { Button } from "@/components/ui/Button";
import { useData } from "@/components/workspace/WorkspaceProvider";
import { toast } from "sonner";

export default function AdminEvaluations() {
  const { getEvaluations, getProject, getUser, evaluationTotal } = useData();
  const all = getEvaluations();
  const [status, setStatus] = useState("all");
  const released = all.filter((e) => e.status === "released");
  const finals = released.filter((e) => e.type === "final");
  const avg = finals.length ? Math.round(finals.reduce((s, e) => s + (evaluationTotal(e) / (e.outOf || 100)) * 100, 0) / finals.length) : 0;
  const visible = all.filter((e) => status === "all" || e.status === status);

  const onExport = () => {
    if (!visible.length) {
      toast.error("No evaluations to export in this view.");
      return;
    }
    exportEvaluationsCsv(visible, getProject, getUser, evaluationTotal);
    toast.success(`Exported ${visible.length} evaluation record(s) to CSV.`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Evaluations"
        description="Review, approve & release marks to students, or export official university CSV grade sheets."
        actions={
          <Button variant="secondary" onClick={onExport} disabled={!visible.length}>
            <Download className="h-4 w-4" aria-hidden="true" /> Export CSV
          </Button>
        }
      />
      <StatGrid cols={3}>
        <StatCard label="Released evaluations" value={released.length} icon={ClipboardCheck} hint="Visible to teams" />
        <StatCard label="Awaiting approval / release" value={all.length - released.length} icon={FilePen} hint="Click Approve & Release below" />
        <StatCard label="Average final mark" value={avg} suffix="/100" icon={Gauge} hint="Released final evaluations" />
      </StatGrid>
      <AnalyticsCard title="Evaluation records" action={<Tabs tabs={[{ value: "all", label: "All" }, { value: "released", label: "Released" }, { value: "recorded", label: "Recorded" }]} value={status} onChange={setStatus} layoutId="admin-eval" />}>
        <EvaluationTable evaluations={visible} allowRelease />
      </AnalyticsCard>
    </div>
  );
}

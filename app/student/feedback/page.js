"use client";

import { useState } from "react";
import { AnalyticsCard, PageHeader } from "@/components/dashboard/Widgets";
import { FeedbackList } from "@/components/dashboard/views/Lists";
import { Tabs } from "@/components/ui/Controls";
import { useData } from "@/components/workspace/WorkspaceProvider";

const TYPES = [
  { value: "all", label: "All" },
  { value: "approval", label: "Approvals" },
  { value: "revision", label: "Revisions" },
  { value: "comment", label: "Comments" },
];

export default function StudentFeedback() {
  const { getCurrentUser, getFeedback, getProjectsForStudent } = useData();
  const ids = getProjectsForStudent(getCurrentUser().id).map((p) => p.id);
  const all = getFeedback(ids);
  const [type, setType] = useState("all");
  return (
    <>
      <PageHeader title="Feedback" description="Supervisor comments on your submissions, newest first." />
      <AnalyticsCard title={`${all.length} comments`} action={<Tabs tabs={TYPES} value={type} onChange={setType} layoutId="feedback-type" className="max-w-full overflow-x-auto" />}>
        <FeedbackList items={all.filter((f) => type === "all" || f.type === type)} />
      </AnalyticsCard>
    </>
  );
}

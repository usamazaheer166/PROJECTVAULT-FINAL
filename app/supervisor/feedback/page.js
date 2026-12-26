"use client";

import { useState } from "react";
import { AnalyticsCard, PageHeader } from "@/components/dashboard/Widgets";
import { FeedbackList } from "@/components/dashboard/views/Lists";
import { FormField } from "@/components/ui/FormField";
import { FilterDropdown } from "@/components/ui/Controls";
import { Button } from "@/components/ui/Button";
import { useData } from "@/components/workspace/WorkspaceProvider";
import { api } from "@/lib/api-client/client";
import { fieldErrors } from "@/lib/api-client/uploads";
import { feedbackTypeToDb } from "@/lib/adapters";

export default function SupervisorFeedback() {
  const { getCurrentUser, getFeedback, getMilestones, getProjectsForSupervisor, act } = useData();
  const projects = getProjectsForSupervisor(getCurrentUser().id).filter((p) => p.status !== "rejected");
  const [projectId, setProjectId] = useState(projects[0]?.id || "");
  const milestones = projectId ? getMilestones(projectId) : [];
  const [busy, setBusy] = useState(false);
  const [milestoneId, setMilestoneId] = useState("");
  const [type, setType] = useState("comment");
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [historyFilter, setHistoryFilter] = useState("all");
  const history = getFeedback(projects.map((p) => p.id)).filter((f) => historyFilter === "all" || f.projectId === historyFilter);

  const submit = async (e) => {
    e.preventDefault();
    if (!projectId) return setError("Choose a project.");
    if (comment.trim().length < 10) return setError("Write at least 10 characters.");
    setBusy(true);
    const result = await act(
      () => api.post("/feedback", { projectId, milestoneId: milestoneId || null, feedbackType: feedbackTypeToDb(type), feedbackText: comment.trim() }),
      { success: "Feedback sent to the team." },
    );
    setBusy(false);
    if (result.ok) setComment("");
    else setError(fieldErrors(result.error).feedbackText || result.error?.message || "Feedback could not be sent.");
  };

  return (
    <>
      <PageHeader title="Feedback" description="Write feedback for a project or milestone and review what you've sent." />
      <div className="grid gap-6 xl:grid-cols-[400px_minmax(0,1fr)]">
        <AnalyticsCard title="New feedback" className="h-fit">
          <form noValidate onSubmit={submit} className="space-y-4">
            <FormField as="select" label="Project" name="projectId" value={projectId} onChange={(e) => { setProjectId(e.target.value); setMilestoneId(""); }} options={projects.map((p) => ({ value: p.id, label: p.title.split(":")[0] }))} />
            <FormField as="select" label="Related milestone" name="milestoneId" value={milestoneId} onChange={(e) => setMilestoneId(e.target.value)}>
              <option value="" className="bg-panel">General project feedback</option>
              {milestones.map((m) => <option key={m.id} value={m.id} className="bg-panel">{m.title}</option>)}
            </FormField>
            <FormField as="select" label="Type" name="type" value={type} onChange={(e) => setType(e.target.value)} options={[{ value: "comment", label: "Comment" }, { value: "revision", label: "Revision request" }, { value: "approval", label: "Approval" }]} />
            <FormField as="textarea" label="Feedback" name="comment" rows={5} value={comment} onChange={(e) => { setComment(e.target.value); setError(""); }} error={error} />
            <Button type="submit" className="w-full" disabled={busy || !projectId}>{busy ? "Sending…" : "Send feedback"}</Button>
          </form>
        </AnalyticsCard>
        <AnalyticsCard title="Feedback history" action={<FilterDropdown label="Project" value={historyFilter} onChange={setHistoryFilter} options={[{ value: "all", label: "All" }, ...projects.map((p) => ({ value: p.id, label: p.title.split(":")[0] }))]} className="w-56" />}>
          <FeedbackList items={history} />
        </AnalyticsCard>
      </div>
    </>
  );
}

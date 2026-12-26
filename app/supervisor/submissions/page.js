"use client";

import { useState } from "react";
import { MessageSquareReply } from "lucide-react";
import { AnalyticsCard, PageHeader } from "@/components/dashboard/Widgets";
import { SubmissionsTable } from "@/components/dashboard/views/Lists";
import { Tabs } from "@/components/ui/Controls";
import { Modal } from "@/components/ui/Modal";
import { FormField } from "@/components/ui/FormField";
import { Button } from "@/components/ui/Button";
import { useData } from "@/components/workspace/WorkspaceProvider";
import { api } from "@/lib/api-client/client";
import { submissionDecisionToDb } from "@/lib/adapters";
import { formatDate } from "@/lib/utils";

const FILTERS = [
  { value: "all", label: "All" },
  { value: "under_review", label: "To review" },
  { value: "reviewed", label: "Reviewed" },
];

export default function SupervisorSubmissions() {
  const { getCurrentUser, getMilestone, getProject, getProjectsForSupervisor, getSubmissions, getUser, act } = useData();
  const ids = getProjectsForSupervisor(getCurrentUser().id).map((p) => p.id);
  const [busy, setBusy] = useState(false);
  const all = getSubmissions(ids);
  const [filter, setFilter] = useState("all");
  const [active, setActive] = useState(null);
  const [decision, setDecision] = useState("accepted");
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const shown = all.filter((s) => filter === "all" || (filter === "reviewed" ? s.status !== "under_review" : s.status === filter));
  const canReview = (s) => s.status === "under_review";

  const close = () => { setActive(null); setComment(""); setError(""); setDecision("accepted"); };
  const submit = async (e) => {
    e.preventDefault();
    if (comment.trim().length < 10) return setError("Add feedback of at least 10 characters.");
    setBusy(true);
    // review_submission RPC (atomic): submission status + milestone status + feedback row change together.
    const result = await act(
      () => api.post(`/submissions/${active.id}/review`, { decision: submissionDecisionToDb(decision), feedback: comment.trim() }),
      { success: decision === "accepted" ? "Submission accepted." : "Revision requested." },
    );
    setBusy(false);
    if (result.ok) close(); else setError(result.error?.message || "The review could not be saved.");
  };

  return (
    <>
      <PageHeader title="Submissions" description="Milestone work submitted by your teams." />
      <AnalyticsCard title={`${shown.length} submissions`} action={<Tabs tabs={FILTERS} value={filter} onChange={setFilter} layoutId="sv-sub-filter" />}>
        <SubmissionsTable
          submissions={shown}
          reviewAction={(s) => canReview(s) && (
            <button type="button" onClick={() => setActive(s)} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-glow hover:bg-electric/10" aria-label={`Review ${s.title}`}>
              <MessageSquareReply className="h-4 w-4" aria-hidden="true" /> Review
            </button>
          )}
        />
      </AnalyticsCard>
      <Modal open={Boolean(active)} onClose={close} title="Review submission" description={active ? `${active.title} · ${getProject(active.projectId)?.title.split(":")[0]}` : ""} size="lg">
        {active && (
          <form noValidate onSubmit={submit} className="space-y-5">
            <dl className="grid gap-3 rounded-xl border border-line bg-deep/50 p-4 text-sm sm:grid-cols-2">
              <div><dt className="text-xs text-mist">File</dt><dd className="mt-0.5 break-all">{active.fileName} ({active.fileSize})</dd></div>
              <div><dt className="text-xs text-mist">Milestone</dt><dd className="mt-0.5">{getMilestone(active.milestoneId)?.title}</dd></div>
              <div><dt className="text-xs text-mist">Submitted by</dt><dd className="mt-0.5">{getUser(active.submittedBy)?.name}</dd></div>
              <div><dt className="text-xs text-mist">Date</dt><dd className="mt-0.5">{formatDate(active.submittedAt)} · version {active.version}</dd></div>
            </dl>
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Decision</legend>
              <Tabs tabs={[{ value: "accepted", label: "Accept" }, { value: "revision_requested", label: "Request revision" }]} value={decision} onChange={setDecision} layoutId="sv-decision" />
            </fieldset>
            <FormField as="textarea" label="Feedback" name="feedback" rows={4} value={comment} onChange={(e) => { setComment(e.target.value); setError(""); }} error={error} />
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="ghost" onClick={close}>Cancel</Button>
              <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save review"}</Button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}

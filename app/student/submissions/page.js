"use client";

import { useState } from "react";
import { toast } from "sonner";
import { AnalyticsCard, PageHeader } from "@/components/dashboard/Widgets";
import { SubmissionsTable } from "@/components/dashboard/views/Lists";
import { FileUpload } from "@/components/ui/FileUpload";
import { FormField } from "@/components/ui/FormField";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/States";
import { useData } from "@/components/workspace/WorkspaceProvider";
import { api } from "@/lib/api-client/client";
import { fieldErrors, submissionCategory, uploadFiles } from "@/lib/api-client/uploads";

/**
 * Real workflow: (1) POST /api/milestones/:id/submit creates the submission record (the DB moves the milestone to
 * "submitted"), (2) each file is uploaded to the private bucket against that submission. If some files fail, the record
 * already exists, so a retry only uploads the missing files to the SAME submission; success is shown only when the
 * server confirmed every step.
 */
export default function StudentSubmissions() {
  const { getCurrentUser, getMilestones, getProjectsForStudent, getSubmissions, refresh } = useData();
  const projects = getProjectsForStudent(getCurrentUser().id);
  const active = projects.find((p) => p.status === "in_progress") || projects.find((p) => p.status === "approved");
  const open = active ? getMilestones(active.id).filter((m) => m.status === "pending" || m.status === "revision_requested" || m.status === "overdue") : [];
  const [milestoneId, setMilestoneId] = useState("");
  const [note, setNote] = useState("");
  const [files, setFiles] = useState([]);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(null); // { submissionId, projectId } when the record exists but files remain

  const selected = milestoneId || open[0]?.id || "";
  const milestone = open.find((m) => m.id === selected);

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    if (!selected) next.milestoneId = "Choose a milestone.";
    if (!files.length) next.file = "Attach at least one file.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      let submissionId = pending?.submissionId;
      const projectId = pending?.projectId || active.id;
      if (!submissionId) {
        try {
          const { data } = await api.post(`/milestones/${selected}/submit`, { title: milestone.title, description: note.trim() || null });
          submissionId = data.id;
        } catch (error) {
          setErrors({ ...fieldErrors(error), form: error.message });
          toast.error(error.message || "The submission could not be created");
          return;
        }
      }
      const { uploaded, failed } = await uploadFiles({ files, projectId, submissionId, categoryFor: submissionCategory });
      if (failed.length) {
        setPending({ submissionId, projectId });
        setFiles(failed.map((f) => f.file));
        toast.error(`${failed.length} of ${files.length} file(s) failed: ${failed[0].error?.message || "upload error"}. Your submission is saved; retry to upload the rest.`);
      } else {
        setPending(null); setFiles([]); setNote(""); setMilestoneId("");
        toast.success(`Submitted ${uploaded.length} file${uploaded.length === 1 ? "" : "s"} for “${milestone?.title ?? "milestone"}”.`);
      }
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Submissions" description="Upload work against a milestone and follow its review." />
      <div className="grid gap-6 xl:grid-cols-[380px_minmax(0,1fr)]">
        <AnalyticsCard title="New submission" className="h-fit">
          {!active ? (
            <EmptyState title="No active project" description="You can submit work once your proposal is approved and milestones are planned." />
          ) : open.length === 0 && !pending ? (
            <EmptyState title="No open milestones" description="Every milestone is submitted or completed. New ones will appear here." />
          ) : (
            <form noValidate onSubmit={submit} className="space-y-4">
              {pending && <p role="status" className="rounded-xl border border-warn/30 bg-warn/10 px-3 py-2 text-sm text-warn">Your submission was created, but some files didn&apos;t upload. Retry to attach the remaining files.</p>}
              <FormField as="select" label="Milestone" name="milestoneId" value={selected} disabled={Boolean(pending)} onChange={(e) => setMilestoneId(e.target.value)} error={errors.milestoneId} options={open.map((m) => ({ value: m.id, label: m.title }))} />
              <FileUpload label="Files & Images" multiple maxSizeMB={50} accept=".pdf,.doc,.docx,.zip,.pptx,.mp4,.png,.jpg,.jpeg" files={files} onChange={(f) => { setFiles(f); setErrors((er) => ({ ...er, file: undefined })); }} error={errors.file} />
              <FormField as="textarea" label="Note to supervisor (optional)" name="note" rows={3} value={note} disabled={Boolean(pending)} onChange={(e) => setNote(e.target.value)} error={errors.description} />
              {errors.form && <p role="alert" className="text-sm text-danger">{errors.form}</p>}
              <Button type="submit" className="w-full" disabled={busy}>{busy ? "Uploading…" : pending ? "Retry upload" : "Upload submission"}</Button>
            </form>
          )}
        </AnalyticsCard>
        <AnalyticsCard title="Submission history">
          <SubmissionsTable submissions={getSubmissions(projects.map((p) => p.id))} showProject={false} />
        </AnalyticsCard>
      </div>
    </>
  );
}

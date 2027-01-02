"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Award, CircleCheck, Download, FileText, FolderX, History, Layers, MessageSquareReply, Pencil, RotateCcw, Send, SlidersHorizontal, Trash2, Upload, XCircle } from "lucide-react";
import { AnalyticsCard } from "@/components/dashboard/Widgets";
import { FeedbackList, MilestoneList } from "@/components/dashboard/views/Lists";
import { FypReportModal } from "@/components/dashboard/FypReportModal";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { FormField } from "@/components/ui/FormField";
import { FileUpload } from "@/components/ui/FileUpload";
import { ConfirmationDialog } from "@/components/ui/ConfirmationDialog";
import { EmptyState } from "@/components/ui/States";
import { toast } from "sonner";
import { useData } from "@/components/workspace/WorkspaceProvider";
import { api } from "@/lib/api-client/client";
import { fieldErrors, openDocument, uploadFiles } from "@/lib/api-client/uploads";
import { PROPOSAL_DECISION_TO_API } from "@/lib/adapters";
import { PROJECT_CATEGORIES } from "@/lib/ui-constants";
import { formatDate } from "@/lib/utils";

export function ProjectNotFound({ backHref }) {
  return (
    <EmptyState
      icon={FolderX}
      title="Project not found"
      description="It may have been removed, or the link is incorrect."
      action={<Button href={backHref} variant="secondary">Back to projects</Button>}
    />
  );
}

/** Full project record with proposal revision editing, revision history, document/image uploads, status transitions, and draft deletion. */
export function ProjectDetail({ projectId, backHref, reviewSlot }) {
  const router = useRouter();
  const { getCurrentUser, getFeedback, getMilestones, getProject, getTeam, getTeamMembers, getUser, getEvaluations, getEvaluationCriteria, getDepartments, evaluationTotal, currentSession, act } = useData();
  const me = getCurrentUser();
  const project = getProject(projectId);

  const [reportOpen, setReportOpen] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({ title: "", abstract: "", description: "", category: "" });
  const [editFile, setEditFile] = useState([]);
  const [editErrors, setEditErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [deleteDoc, setDeleteDoc] = useState(null);
  const [deleteDraftOpen, setDeleteDraftOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [nextStatus, setNextStatus] = useState("in_progress");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [extraFiles, setExtraFiles] = useState([]);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyData, setHistoryData] = useState(null);
  const [historyError, setHistoryError] = useState(null);

  if (!project) return <ProjectNotFound backHref={backHref} />;
  const team = getTeam(project.teamId);
  const members = getTeamMembers(team);
  const supervisor = getUser(project.supervisorId);
  const milestones = getMilestones(project.id);
  const feedback = getFeedback([project.id]);
  const evaluations = getEvaluations([project.id]);
  const done = milestones.filter((m) => m.status === "completed").length;

  const canReviseProposal =
    me &&
    ["draft", "changes_requested"].includes(project.status) &&
    (me.role === "admin" || team?.leaderId === me.id);

  const canDeleteDraft = me && project.status === "draft" && (me.role === "admin" || team?.leaderId === me.id);

  const canChangeStatus =
    me &&
    ["approved", "in_progress"].includes(project.status) &&
    (me.role === "admin" || (me.role === "supervisor" && project.supervisorId === me.id));

  const openEditor = () => {
    setEditForm({
      title: project.title || "",
      abstract: project.abstract || "",
      description: project.description || "",
      category: project.category || PROJECT_CATEGORIES[0],
    });
    setEditFile([]);
    setEditErrors({});
    setEditOpen(true);
  };

  const saveProposal = async (resubmit) => {
    const er = {};
    if (editForm.title.trim().length < 10) er.title = "Title must be at least 10 characters.";
    if (editForm.abstract.trim().length < 50 || editForm.abstract.trim().length > 600) er.abstract = "Abstract must be 50–600 characters.";
    if (editForm.description.trim().length < 80) er.description = "Description must be at least 80 characters.";
    setEditErrors(er);
    if (Object.keys(er).length) return;

    setBusy(true);
    const updated = await act(
      () => api.patch(`/projects/${project.id}`, {
        title: editForm.title.trim(),
        abstract: editForm.abstract.trim(),
        description: editForm.description.trim(),
        category: editForm.category,
      }),
      { refresh: !resubmit && !editFile.length, success: !resubmit && !editFile.length ? "Proposal changes saved." : undefined }
    );
    if (!updated.ok) {
      setBusy(false);
      setEditErrors((cur) => ({ ...cur, ...fieldErrors(updated.error) }));
      return;
    }

    if (editFile.length > 0) {
      const up = await uploadFiles({ files: editFile, projectId: project.id, categoryFor: () => "proposal" });
      if (up.failed.length > 0) {
        toast.error(up.failed[0].error?.message || "Could not upload revised proposal document.");
        setBusy(false);
        return;
      }
      if (!resubmit) {
        await act(async () => ({ ok: true }), { success: "Updated proposal and uploaded document." });
      }
    }

    if (resubmit) {
      const sub = await act(
        () => api.post(`/projects/${project.id}/submit`),
        { success: "Proposal resubmitted for review." }
      );
      setBusy(false);
      if (sub.ok) setEditOpen(false);
      return;
    }

    setBusy(false);
    setEditOpen(false);
  };

  const loadHistory = async () => {
    setHistoryOpen(true);
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const res = await api.get(`/projects/${project.id}/revisions`);
      setHistoryData(res.data || { revisions: [], reviews: [] });
    } catch (e) {
      setHistoryError(e?.message || "Could not load proposal history.");
    } finally {
      setHistoryLoading(false);
    }
  };

  const canDeleteDoc = (doc) => me && (me.role === "admin" || doc.uploadedBy === me.id);

  return (
    <div>
      <Link href={backHref} className="mb-5 inline-flex items-center gap-1.5 text-sm text-mist hover:text-frost">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to projects
      </Link>
      <section className="surface-strong relative mb-6 overflow-hidden rounded-3xl p-6 sm:p-8">
        <div aria-hidden="true" className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-electric/20 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={project.status} />
            {project.delayed && <StatusBadge status="delayed" label="Behind schedule" />}
            {project.category && <span className="rounded-full bg-electric/12 px-2.5 py-1 text-xs text-glow">{project.category}</span>}
            {project.proposalRevision != null && <span className="rounded-full border border-line px-2.5 py-0.5 text-xs text-mist">Rev {project.proposalRevision}</span>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" href={`${backHref}/${project.id}/workspace`}>
              <Layers className="h-4 w-4" aria-hidden="true" /> Open workspace
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setReportOpen(true)}>
              <Award className="h-4 w-4" aria-hidden="true" /> Official report
            </Button>
            <Button size="sm" variant="secondary" onClick={loadHistory}>
              <History className="h-4 w-4" aria-hidden="true" /> Revision history
            </Button>
            {canChangeStatus && (
              <Button size="sm" variant="secondary" onClick={() => { setNextStatus(project.dbProjectStatus === "in_progress" ? "completed" : "in_progress"); setStatusOpen(true); }}>
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" /> Update status
              </Button>
            )}
            {canReviseProposal && (
              <Button size="sm" onClick={openEditor}>
                <Pencil className="h-4 w-4" aria-hidden="true" /> Edit &amp; resubmit proposal
              </Button>
            )}
            {canDeleteDraft && (
              <Button size="sm" variant="ghost" className="text-danger hover:text-danger" onClick={() => setDeleteDraftOpen(true)}>
                <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete draft
              </Button>
            )}
          </div>
        </div>
        <h1 className="relative mt-4 max-w-3xl text-2xl font-semibold leading-tight sm:text-3xl">{project.title}</h1>
        <p className="relative mt-3 max-w-3xl text-sm leading-relaxed text-mist">{project.abstract}</p>
        {canReviseProposal && project.status === "changes_requested" && (
          <div role="status" className="relative mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warn/35 bg-warn/10 px-4 py-3 text-sm">
            <p className="text-frost">Revisions were requested for this proposal. Review the history, update your proposal, and resubmit it.</p>
            <Button size="sm" onClick={openEditor}><Send className="h-3.5 w-3.5" aria-hidden="true" />Revise &amp; resubmit</Button>
          </div>
        )}
        <div className="relative mt-6 grid gap-5 sm:grid-cols-3">
          <ProgressBar value={project.progress} label="Overall progress" />
          <div><p className="text-xs text-mist">Milestones</p><p className="mt-1 font-display text-lg font-semibold">{done} of {milestones.length} complete</p></div>
          <div><p className="text-xs text-mist">Final deadline</p><p className="mt-1 font-display text-lg font-semibold">{formatDate(project.dueDate)}</p></div>
        </div>
      </section>

      {reviewSlot}

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="min-w-0 space-y-6 xl:col-span-2">
          <AnalyticsCard title="Project description">
            <p className="text-sm leading-relaxed text-frost/90">{project.description}</p>
            <dl className="mt-5 grid gap-4 border-t border-line pt-5 text-sm sm:grid-cols-3">
              <div><dt className="text-xs text-mist">Submitted</dt><dd className="mt-1">{formatDate(project.createdAt)}</dd></div>
              <div><dt className="text-xs text-mist">Last updated</dt><dd className="mt-1">{formatDate(project.updatedAt)}</dd></div>
              <div><dt className="text-xs text-mist">Category</dt><dd className="mt-1">{project.category || "—"}</dd></div>
            </dl>
          </AnalyticsCard>
          <AnalyticsCard title="Milestones" description="Weighted checkpoints for this project">
            <MilestoneList milestones={milestones} />
          </AnalyticsCard>
          <AnalyticsCard title="Evaluation" description="Marks and comments from your supervisor">
            {evaluations.length === 0 ? (
              <p className="text-sm text-mist">No evaluation has been released for this project yet.</p>
            ) : (
              <ul className="space-y-5">
                {evaluations.map((e) => (
                  <li key={e.id} className="rounded-xl border border-line p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-display text-2xl font-semibold tabular-nums">{e.total}<span className="text-base text-mist">/{e.outOf}</span></p>
                      <div className="flex items-center gap-2 text-xs text-mist"><span className="capitalize">{e.type}</span><StatusBadge status={e.status} /></div>
                    </div>
                    {e.scores && (
                      <div className="mt-3 grid gap-2 sm:grid-cols-2">
                        {getEvaluationCriteria().map((c) => <ProgressBar key={c.key} size="sm" label={`${c.label} (${e.scores[c.key] ?? 0}/${c.max})`} value={Math.round(((e.scores[c.key] ?? 0) / c.max) * 100)} />)}
                      </div>
                    )}
                    {e.comments && <p className="mt-3 text-sm leading-relaxed text-frost/90">{e.comments}</p>}
                    <p className="mt-2 text-xs text-mist">{formatDate(e.evaluatedAt)}</p>
                  </li>
                ))}
              </ul>
            )}
          </AnalyticsCard>
          <AnalyticsCard title="Feedback">
            <FeedbackList items={feedback} showProject={false} />
          </AnalyticsCard>
        </div>
        <div className="min-w-0 space-y-6">
          <AnalyticsCard title={`Team ${team?.name || ""}`}>
            <ul className="space-y-3">
              {members.map((m) => (
                <li key={m.id} className="flex items-center gap-3">
                  <Avatar name={m.name} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{m.name}</p>
                    <p className="text-xs text-mist">{m.regNo || "—"}</p>
                  </div>
                  {team?.leaderId === m.id && <span className="rounded-full bg-electric/15 px-2 py-0.5 text-[11px] font-semibold text-glow">Leader</span>}
                </li>
              ))}
            </ul>
          </AnalyticsCard>
          <AnalyticsCard title="Supervisor">
            {supervisor ? (
              <div className="flex items-center gap-3">
                <Avatar name={supervisor.name} />
                <div>
                  <p className="text-sm font-semibold">{supervisor.name}</p>
                  <p className="text-xs text-mist">{[supervisor.designation, supervisor.department].filter(Boolean).join(", ")}</p>
                  <p className="mt-0.5 text-xs text-glow">{supervisor.email}</p>
                </div>
              </div>
            ) : (
              <p className="text-sm text-mist">A supervisor will be assigned after the FYP office reviews the proposal.</p>
            )}
          </AnalyticsCard>
          <AnalyticsCard
            title="Documents & Images"
            action={
              me && (
                <Button size="sm" variant="ghost" onClick={() => { setExtraFiles([]); setUploadOpen(true); }}>
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />Upload
                </Button>
              )
            }
          >
            {project.documents.length ? (
              <ul className="space-y-2.5">
                {project.documents.map((d) => (
                  <li key={d.id} className="flex items-center gap-3 rounded-xl border border-line bg-deep/40 px-3 py-2.5">
                    <FileText className="h-4 w-4 shrink-0 text-glow" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{d.name}</p>
                      <p className="text-[11px] text-mist">{d.type} · {d.size} · {formatDate(d.uploadedAt)}</p>
                    </div>
                    <button type="button" onClick={() => openDocument(d.id).catch((e) => toast.error(e.message || "The download could not start"))} className="rounded-lg p-1.5 text-mist hover:bg-electric/15 hover:text-aqua cursor-pointer" aria-label={`Download ${d.name}`}>
                      <Download className="h-4 w-4" />
                    </button>
                    {canDeleteDoc(d) && (
                      <button type="button" onClick={() => setDeleteDoc(d)} className="rounded-lg p-1.5 text-mist hover:bg-danger/15 hover:text-danger cursor-pointer" aria-label={`Delete ${d.name}`}>
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-mist">No documents uploaded.</p>
            )}
          </AnalyticsCard>
        </div>
      </div>

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit & resubmit proposal" description="Update your proposal details, optionally attach a revised document, and resubmit for review." size="lg">
        <div className="space-y-4">
          <FormField label="Project title" name="editTitle" value={editForm.title} onChange={(e) => setEditForm((f) => ({ ...f, title: e.target.value }))} error={editErrors.title} required />
          <FormField as="select" label="Category" name="editCategory" value={editForm.category} onChange={(e) => setEditForm((f) => ({ ...f, category: e.target.value }))} options={PROJECT_CATEGORIES} />
          <FormField as="textarea" label="Abstract" name="editAbstract" rows={3} value={editForm.abstract} onChange={(e) => setEditForm((f) => ({ ...f, abstract: e.target.value }))} error={editErrors.abstract} hint="50–600 characters" required />
          <FormField as="textarea" label="Detailed description" name="editDescription" rows={5} value={editForm.description} onChange={(e) => setEditForm((f) => ({ ...f, description: e.target.value }))} error={editErrors.description} hint="At least 80 characters" required />
          <FileUpload label="Revised proposal document (optional)" accept=".pdf,.doc,.docx" maxSizeMB={10} files={editFile} onChange={setEditFile} />
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button variant="secondary" disabled={busy} onClick={() => saveProposal(false)}>{busy ? "Saving…" : "Save draft"}</Button>
            <Button disabled={busy} onClick={() => saveProposal(true)}><Send className="h-4 w-4" aria-hidden="true" />{busy ? "Submitting…" : "Save & resubmit"}</Button>
          </div>
        </div>
      </Modal>

      <Modal open={historyOpen} onClose={() => setHistoryOpen(false)} title="Proposal revisions & review history" description="Audit trail of proposal snapshots and reviewer decisions." size="lg">
        {historyLoading ? (
          <div className="space-y-3 py-4"><div className="skeleton h-16 rounded-xl" /><div className="skeleton h-16 rounded-xl" /></div>
        ) : historyError ? (
          <p className="py-4 text-sm text-danger">{historyError}</p>
        ) : (
          <div className="space-y-6">
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-mist">Review decisions ({historyData?.reviews?.length || 0})</h3>
              {historyData?.reviews?.length ? (
                <ul className="space-y-2.5">
                  {historyData.reviews.map((r) => (
                    <li key={r.id} className="rounded-xl border border-line bg-deep/40 p-3.5 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">{r.reviewer?.full_name || "Reviewer"} · Rev {r.revision_number}</span>
                        <StatusBadge status={r.review_status} />
                      </div>
                      {r.comments && <p className="mt-2 text-xs leading-relaxed text-frost/90">{r.comments}</p>}
                      <p className="mt-1.5 text-[11px] text-mist">{formatDate(r.reviewed_at)}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-mist">No proposal reviews recorded yet.</p>
              )}
            </div>
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-mist">Proposal snapshots ({historyData?.revisions?.length || 0})</h3>
              {historyData?.revisions?.length ? (
                <ul className="space-y-2.5">
                  {historyData.revisions.map((rev) => (
                    <li key={rev.id} className="rounded-xl border border-line bg-deep/40 p-3.5 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">Revision {rev.revision_number}: {rev.project_title}</span>
                        <span className="text-[11px] text-mist">{formatDate(rev.created_at)}</span>
                      </div>
                      {rev.abstract && <p className="mt-1.5 line-clamp-2 text-xs text-mist">{rev.abstract}</p>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-mist">No submitted snapshots yet.</p>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmationDialog
        open={Boolean(deleteDoc)}
        onClose={() => setDeleteDoc(null)}
        title="Delete document?"
        description={deleteDoc ? `Remove "${deleteDoc.name}" permanently from storage?` : ""}
        confirmLabel="Delete"
        tone="danger"
        onConfirm={async () => {
          const doc = deleteDoc;
          setDeleteDoc(null);
          await act(() => api.delete(`/documents/${doc.id}`), { success: `Deleted ${doc.name}.` });
        }}
      />

      <ConfirmationDialog
        open={deleteDraftOpen}
        onClose={() => setDeleteDraftOpen(false)}
        title="Delete draft proposal?"
        description={`"${project.title}" will be permanently deleted. This cannot be undone.`}
        confirmLabel="Delete draft"
        tone="danger"
        onConfirm={async () => {
          setDeleteDraftOpen(false);
          const r = await act(() => api.delete(`/projects/${project.id}`), { success: "Draft proposal deleted." });
          if (r.ok) router.push(backHref);
        }}
      />

      <Modal open={statusOpen} onClose={() => setStatusOpen(false)} title="Update project status" description="Transition this approved project across active Phase-2 states.">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            const r = await act(() => api.patch(`/projects/${project.id}/status`, { status: nextStatus }), { success: "Project status updated." });
            setBusy(false);
            if (r.ok) setStatusOpen(false);
          }}
          className="space-y-4"
        >
          <FormField
            as="select"
            label="Project status"
            name="projectStatus"
            value={nextStatus}
            onChange={(e) => setNextStatus(e.target.value)}
            options={[
              { value: "in_progress", label: "In progress" },
              { value: "under_review", label: "Under review" },
              { value: "completed", label: "Completed" },
              { value: "cancelled", label: "Cancelled" },
            ]}
          />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setStatusOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? "Updating…" : "Save status"}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={uploadOpen} onClose={() => setUploadOpen(false)} title="Upload project document or image" description="Attach supporting documents or system diagrams (PDF, Word, PNG, JPG up to 10 MB).">
        <div className="space-y-4">
          <FileUpload label="Document or image" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg" maxSizeMB={10} files={extraFiles} onChange={setExtraFiles} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setUploadOpen(false)}>Cancel</Button>
            <Button
              disabled={busy || !extraFiles.length}
              onClick={async () => {
                setBusy(true);
                const up = await uploadFiles({ files: extraFiles, projectId: project.id, categoryFor: () => "supporting" });
                setBusy(false);
                if (up.failed.length) {
                  toast.error(up.failed[0].error?.message || "Upload failed.");
                } else {
                  setUploadOpen(false);
                  setExtraFiles([]);
                  await act(async () => ({ ok: true }), { success: "File uploaded to project." });
                }
              }}
            >
              {busy ? "Uploading…" : "Upload file"}
            </Button>
          </div>
        </div>
      </Modal>

      <FypReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        project={project}
        team={team}
        members={members}
        supervisor={supervisor}
        milestones={milestones}
        evaluation={evaluations.find((e) => e.type === "final") || evaluations[0] || null}
        evaluationTotal={evaluationTotal}
        departmentName={getDepartments().find((d) => d.id === project.departmentId)?.department_name}
        sessionName={currentSession?.session_name}
      />
    </div>
  );
}

const DECISIONS = {
  approve: { label: "Approve proposal", tone: "primary", icon: CircleCheck, text: "The team will be notified and milestones will open." },
  changes: { label: "Request changes", tone: "primary", icon: RotateCcw, text: "The team will be asked to revise and resubmit the proposal." },
  reject: { label: "Reject proposal", tone: "danger", icon: XCircle, text: "The team will need to submit a new proposal. This is hard to undo." },
};

/** Supervisor (and admin) review panel: decision with required comments + confirmation. */
export function ReviewPanel({ projectId }) {
  const { getProject, act } = useData();
  const project = getProject(projectId);
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(null);
  if (!project) return null;

  const start = (key) => {
    if (key !== "approve" && comment.trim().length < 10) {
      setError("Add at least a short comment so the team knows what to change.");
      return;
    }
    setError("");
    setPending(key);
  };

  return (
    <AnalyticsCard title="Proposal review" description="Read the proposal, then record your decision." className="mb-6">
      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <div className="rounded-2xl border border-line bg-deep/50 p-4">
          <p className="mb-3 flex items-center gap-2 text-sm font-semibold"><FileText className="h-4 w-4 text-glow" aria-hidden="true" /> Proposal preview</p>
          <div className="space-y-2 rounded-xl bg-night/60 p-4">
            <p className="font-display text-sm font-semibold">{project.title}</p>
            <p className="text-xs leading-relaxed text-mist">{project.abstract}</p>
            <div className="space-y-1.5 pt-2" aria-hidden="true">
              {[92, 100, 84, 96, 70].map((w, i) => <div key={i} className="h-1.5 rounded-full bg-frost/[0.08]" style={{ width: `${w}%` }} />)}
            </div>
          </div>
          <p className="mt-3 text-xs text-mist">{project.documents[0]?.name || "No proposal document attached"}</p>
        </div>
        <div>
          <FormField as="textarea" label="Review comments" name="reviewComment" rows={5} value={comment} onChange={(e) => { setComment(e.target.value); setError(""); }} error={error} hint="Required when requesting changes or rejecting." />
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={() => start("approve")}><CircleCheck className="h-4 w-4" aria-hidden="true" />Approve</Button>
            <Button variant="outline" onClick={() => start("changes")}><MessageSquareReply className="h-4 w-4" aria-hidden="true" />Request changes</Button>
            <Button variant="ghost" className="text-danger hover:text-danger" onClick={() => start("reject")}><XCircle className="h-4 w-4" aria-hidden="true" />Reject</Button>
          </div>
        </div>
      </div>
      <ConfirmationDialog
        open={Boolean(pending)}
        onClose={() => setPending(null)}
        title={pending ? DECISIONS[pending].label : ""}
        description={pending ? DECISIONS[pending].text : ""}
        confirmLabel={pending ? DECISIONS[pending].label : ""}
        tone={pending ? DECISIONS[pending].tone : "primary"}
        onConfirm={async () => {
          const key = pending;
          setPending(null);
          const r = await act(() => api.post(`/projects/${projectId}/review`, { decision: PROPOSAL_DECISION_TO_API[key], comments: comment.trim() || undefined }), { success: `${DECISIONS[key].label}: recorded.` });
          if (r.ok) setComment("");
        }}
      />
    </AnalyticsCard>
  );
}

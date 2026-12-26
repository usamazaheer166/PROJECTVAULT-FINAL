"use client";

import { useState } from "react";
import { CalendarClock, CircleCheck, Clock, Download, FileText, MessageSquareText, Pencil, Trash2 } from "lucide-react";
import { DataTable } from "@/components/dashboard/Widgets";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { FormField } from "@/components/ui/FormField";
import { ConfirmationDialog } from "@/components/ui/ConfirmationDialog";
import { EmptyState } from "@/components/ui/States";
import { toast } from "sonner";
import { useData } from "@/components/workspace/WorkspaceProvider";
import { api } from "@/lib/api-client/client";
import { openDocument } from "@/lib/api-client/uploads";
import { feedbackTypeToDb } from "@/lib/adapters";
import { cn, formatDate } from "@/lib/utils";

const MILESTONE_ICON = { completed: CircleCheck, submitted: Clock, pending: CalendarClock, overdue: CalendarClock };

export function MilestoneList({ milestones, showProject = false, renderActions }) {
  const { getProject } = useData();
  if (!milestones.length) return <EmptyState icon={CalendarClock} title="No milestones yet" description="Milestones appear once your proposal is approved." />;
  return (
    <ol className="space-y-3">
      {milestones.map((m, i) => {
        const I = MILESTONE_ICON[m.status] || CalendarClock;
        return (
          <li key={m.id} className={cn("flex flex-wrap items-center gap-4 rounded-xl border p-4", m.status === "overdue" ? "border-danger/30 bg-danger/[0.04]" : "border-line bg-deep/40")}>
            <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", m.status === "completed" ? "bg-aqua/15 text-aqua" : m.status === "overdue" ? "bg-danger/15 text-danger" : "bg-electric/15 text-glow")}>
              <I className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">
                <span className="mr-2 text-mist">{i + 1}.</span>
                {m.title}
              </p>
              <p className="mt-0.5 text-xs text-mist">
                Due {formatDate(m.dueDate)} · Weight {m.weight}%{showProject && ` · ${getProject(m.projectId)?.title.split(":")[0]}`}
              </p>
              {m.description && <p className="mt-1 text-xs text-mist/85">{m.description}</p>}
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status={m.status} />
              {renderActions && renderActions(m)}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function SubmissionsTable({ submissions, showProject = true, reviewAction }) {
  const { getProject, getUser, getCurrentUser, act } = useData();
  const me = getCurrentUser();
  const [filesModal, setFilesModal] = useState(null);
  const [deleteDoc, setDeleteDoc] = useState(null);

  const canDelete = (doc) => me && (me.role === "admin" || doc.uploadedBy === me.id);

  const columns = [
    { key: "title", header: "Submission", render: (s) => (
      <div className="flex items-center gap-3">
        <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-electric/15 text-glow md:flex"><FileText className="h-4 w-4" aria-hidden="true" /></span>
        <div className="min-w-0">
          <p className="font-semibold">{s.title}</p>
          <p className="truncate text-xs text-mist">
            {s.files.length > 1 ? `${s.files.length} files attached` : `${s.fileName} · ${s.fileSize}`} · v{s.version}
          </p>
        </div>
      </div>
    ) },
    ...(showProject ? [{ key: "project", header: "Project", render: (s) => <span className="text-mist">{getProject(s.projectId)?.title.split(":")[0]}</span> }] : []),
    { key: "by", header: "Submitted by", hideOnMobile: true, render: (s) => <span className="text-mist">{getUser(s.submittedBy)?.name}</span> },
    { key: "date", header: "Date", render: (s) => <span className="whitespace-nowrap text-mist">{formatDate(s.submittedAt)}</span> },
    { key: "status", header: "Review status", render: (s) => <StatusBadge status={s.status} /> },
    { key: "actions", header: "", className: "text-right", render: (s) => (
      <div className="flex items-center justify-end gap-1">
        {s.files.length > 1 ? (
          <Button size="sm" variant="ghost" onClick={() => setFilesModal(s)}>
            <Download className="h-3.5 w-3.5" aria-hidden="true" />Files ({s.files.length})
          </Button>
        ) : (
          <button
            type="button"
            onClick={() => (s.files[0] ? openDocument(s.files[0].id).catch((e) => toast.error(e.message || "The download could not start")) : toast.error("This submission has no file attached."))}
            className="rounded-lg p-2 text-mist hover:bg-electric/10 hover:text-frost cursor-pointer"
            aria-label={`Download ${s.fileName}`}
          >
            <Download className="h-4 w-4" />
          </button>
        )}
        {reviewAction && reviewAction(s)}
      </div>
    ) },
  ];

  return (
    <>
      <DataTable
        columns={columns}
        rows={submissions}
        caption="Submissions"
        empty={<EmptyState icon={FileText} title="No submissions yet" description="Uploaded milestone work will appear here." />}
      />
      <Modal open={Boolean(filesModal)} onClose={() => setFilesModal(null)} title={`Attached files: ${filesModal?.title || ""}`} description="Download any file attached to this submission.">
        <ul className="space-y-2.5">
          {(filesModal?.files || []).map((f) => (
            <li key={f.id} className="flex items-center gap-3 rounded-xl border border-line bg-deep/40 px-3.5 py-2.5">
              <FileText className="h-4 w-4 shrink-0 text-glow" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{f.name}</p>
                <p className="text-[11px] text-mist">{f.type} · {f.size} · {formatDate(f.uploadedAt)}</p>
              </div>
              <button
                type="button"
                onClick={() => openDocument(f.id).catch((e) => toast.error(e.message || "The download could not start"))}
                className="rounded-lg p-1.5 text-mist hover:bg-electric/15 hover:text-aqua cursor-pointer"
                aria-label={`Download ${f.name}`}
              >
                <Download className="h-4 w-4" />
              </button>
              {canDelete(f) && (
                <button
                  type="button"
                  onClick={() => setDeleteDoc(f)}
                  className="rounded-lg p-1.5 text-mist hover:bg-danger/15 hover:text-danger cursor-pointer"
                  aria-label={`Delete ${f.name}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      </Modal>
      <ConfirmationDialog
        open={Boolean(deleteDoc)}
        onClose={() => setDeleteDoc(null)}
        title="Delete document?"
        description={deleteDoc ? `Remove "${deleteDoc.name}" permanently from project storage?` : ""}
        confirmLabel="Delete"
        tone="danger"
        onConfirm={async () => {
          const doc = deleteDoc;
          setDeleteDoc(null);
          const res = await act(() => api.delete(`/documents/${doc.id}`), { success: `Deleted ${doc.name}.` });
          if (res.ok) setFilesModal(null);
        }}
      />
    </>
  );
}

export function FeedbackList({ items, showProject = true }) {
  const { getMilestone, getProject, getUser, getCurrentUser, act } = useData();
  const me = getCurrentUser();
  const [editing, setEditing] = useState(null);
  const [text, setText] = useState("");
  const [type, setType] = useState("comment");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const openEdit = (f) => {
    setEditing(f);
    setText(f.comment || "");
    setType(f.type || "comment");
    setError("");
  };

  const saveEdit = async (e) => {
    e.preventDefault();
    if (text.trim().length < 10) {
      setError("Write at least 10 characters.");
      return;
    }
    setBusy(true);
    const res = await act(
      () => api.patch(`/feedback/${editing.id}`, { feedbackText: text.trim(), feedbackType: feedbackTypeToDb(type) }),
      { success: "Updated feedback recorded." }
    );
    setBusy(false);
    if (res.ok) setEditing(null);
    else setError(res.error?.message || "Could not update feedback.");
  };

  if (!items.length) return <EmptyState icon={MessageSquareText} title="No feedback yet" description="Supervisor comments on your submissions will appear here." />;
  return (
    <>
      <ul className="space-y-4">
        {items.map((f) => {
          const author = getUser(f.authorId);
          const milestone = getMilestone(f.milestoneId);
          const canEdit = me?.role === "supervisor" && f.authorId === me.id;
          return (
            <li key={f.id} className="rounded-2xl border border-line bg-deep/40 p-5">
              <div className="flex flex-wrap items-start gap-3">
                <Avatar name={author?.name} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">
                    {author?.name}
                    {f.edited && <span className="ml-2 text-[11px] font-normal text-mist">(edited)</span>}
                  </p>
                  <p className="text-xs text-mist">
                    {formatDate(f.createdAt)}
                    {milestone && ` · ${milestone.title}`}
                    {showProject && ` · ${getProject(f.projectId)?.title.split(":")[0]}`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={f.type} />
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => openEdit(f)}
                      aria-label="Edit feedback"
                      className="rounded-lg p-1.5 text-mist hover:bg-electric/15 hover:text-aqua cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-frost/90">{f.comment}</p>
            </li>
          );
        })}
      </ul>
      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title="Edit feedback" description="Records an updated correction row while preserving the audit history.">
        <form noValidate onSubmit={saveEdit} className="space-y-4">
          <FormField
            as="select"
            label="Feedback type"
            name="editType"
            value={type}
            onChange={(e) => setType(e.target.value)}
            options={[{ value: "comment", label: "Comment" }, { value: "revision", label: "Revision requested" }, { value: "approval", label: "Approval" }]}
          />
          <FormField as="textarea" label="Comment" name="editComment" rows={4} value={text} onChange={(e) => { setText(e.target.value); setError(""); }} error={error} required />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save correction"}</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

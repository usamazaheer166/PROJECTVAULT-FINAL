"use client";

import { useState } from "react";
import { AtSign, CheckSquare, Download, MessageSquare, Paperclip, Pencil, Plus, Reply, Send, Square, Trash2 } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { FileUpload } from "@/components/ui/FileUpload";
import { Avatar } from "@/components/ui/Avatar";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { ConfirmationDialog } from "@/components/ui/ConfirmationDialog";
import { KANBAN_COLUMNS } from "@/components/collaboration/KanbanBoard";
import { api } from "@/lib/api-client/client";
import { openDocument, uploadFiles } from "@/lib/api-client/uploads";
import { formatDate } from "@/lib/utils";
import { toast } from "sonner";

export function TaskDetailModal({
  task,
  projectId,
  me,
  members,
  people,
  peopleById,
  permissions,
  checklists,
  comments,
  documents,
  activities,
  onClose,
  onRefresh,
}) {
  const [form, setForm] = useState(() =>
    task
      ? {
          title: task.title || "",
          description: task.description || "",
          status: task.status || "todo",
          priority: task.priority || "medium",
          assigneeId: task.assignee_id || "",
          category: task.category || "General",
          labels: (task.labels || []).join(", "),
          startDate: task.start_date || "",
          dueDate: task.due_date || "",
        }
      : {}
  );
  const [busy, setBusy] = useState(false);
  const [delConfirm, setDelConfirm] = useState(false);
  const [subTitle, setSubTitle] = useState("");
  const [commentText, setCommentText] = useState("");
  const [replyTo, setReplyTo] = useState(null);
  const [editComment, setEditComment] = useState(null);
  const [editCommentBody, setEditCommentBody] = useState("");
  const [attachFiles, setAttachFiles] = useState([]);

  if (!task) return null;

  const canDelete = permissions.canManageAllTasks || task.created_by === me?.id;
  const doneChecks = checklists.filter((c) => c.is_completed).length;
  const checkPct = checklists.length ? Math.round((doneChecks / checklists.length) * 100) : 0;
  const topComments = comments.filter((c) => !c.parent_id);
  const repliesFor = (id) => comments.filter((c) => c.parent_id === id);

  const saveTask = async (e) => {
    e.preventDefault();
    if (form.title.trim().length < 2) { toast.error("Task title is too short."); return; }
    setBusy(true);
    try {
      await api.patch(`/projects/${projectId}/tasks/${task.id}`, {
        title: form.title.trim(),
        description: form.description.trim(),
        status: form.status,
        priority: form.priority,
        assigneeId: form.assigneeId || null,
        category: form.category.trim() || "General",
        labels: form.labels.trim(),
        startDate: form.startDate || null,
        dueDate: form.dueDate || null,
      });
      toast.success("Task updated.");
      await onRefresh();
    } catch (err) {
      toast.error(err?.message || "Could not update task.");
    } finally {
      setBusy(false);
    }
  };

  const deleteTask = async () => {
    setDelConfirm(false);
    setBusy(true);
    try {
      await api.del(`/projects/${projectId}/tasks/${task.id}`);
      toast.success("Task deleted.");
      onClose();
      await onRefresh();
    } catch (err) {
      toast.error(err?.message || "Could not delete task.");
    } finally {
      setBusy(false);
    }
  };

  const addSubtask = async (e) => {
    e.preventDefault();
    if (!subTitle.trim()) return;
    try {
      await api.post(`/projects/${projectId}/tasks/${task.id}/checklists`, { title: subTitle.trim(), position: checklists.length });
      setSubTitle("");
      await onRefresh();
    } catch (err) {
      toast.error(err?.message || "Could not add subtask.");
    }
  };

  const toggleSubtask = async (item) => {
    try {
      await api.patch(`/projects/${projectId}/tasks/${task.id}/checklists/${item.id}`, { isCompleted: !item.is_completed });
      await onRefresh();
    } catch (err) {
      toast.error(err?.message || "Could not update subtask.");
    }
  };

  const removeSubtask = async (item) => {
    try {
      await api.del(`/projects/${projectId}/tasks/${task.id}/checklists/${item.id}`);
      await onRefresh();
    } catch (err) {
      toast.error(err?.message || "Could not delete subtask.");
    }
  };

  const uploadAttachment = async () => {
    if (!attachFiles.length) return;
    setBusy(true);
    try {
      const up = await uploadFiles({ files: attachFiles, projectId, categoryFor: () => "supporting" });
      if (up.failed.length) {
        toast.error(up.failed[0].error?.message || "Upload failed.");
      } else {
        for (const rec of up.records || []) {
          await api.patch(`/documents/${rec.id}`, { taskId: task.id, folderName: "Task Attachments" });
        }
        setAttachFiles([]);
        toast.success("File attached to task.");
        await onRefresh();
      }
    } catch (err) {
      toast.error(err?.message || "Could not attach file.");
    } finally {
      setBusy(false);
    }
  };

  const postComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    try {
      await api.post(`/projects/${projectId}/tasks/${task.id}/comments`, { body: commentText.trim(), parentId: replyTo?.id || null });
      setCommentText("");
      setReplyTo(null);
      await onRefresh();
    } catch (err) {
      toast.error(err?.message || "Could not post comment.");
    }
  };

  const saveEditComment = async (commentId) => {
    if (!editCommentBody.trim()) return;
    try {
      await api.patch(`/projects/${projectId}/tasks/${task.id}/comments/${commentId}`, { body: editCommentBody.trim() });
      setEditComment(null);
      setEditCommentBody("");
      await onRefresh();
    } catch (err) {
      toast.error(err?.message || "Could not update comment.");
    }
  };

  const removeComment = async (commentId) => {
    try {
      await api.del(`/projects/${projectId}/tasks/${task.id}/comments/${commentId}`);
      await onRefresh();
    } catch (err) {
      toast.error(err?.message || "Could not delete comment.");
    }
  };

  const insertMention = (person) => {
    const first = String(person.name || "").trim().split(/\s+/)[0];
    if (!first) return;
    setCommentText((cur) => `${cur}${cur && !cur.endsWith(" ") ? " " : ""}@${first} `);
  };

  return (
    <>
      <Modal open={Boolean(task)} onClose={onClose} size="xl" title={task.title} description={`Created ${formatDate(task.created_at)} · Updated ${formatDate(task.updated_at)}`}>
        <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
          {/* LEFT: Edit Details + Subtasks + Attachments */}
          <div className="space-y-5">
            <form onSubmit={saveTask} className="space-y-3 rounded-2xl border border-line bg-deep/45 p-4">
              <FormField label="Title" name="title" value={form.title} disabled={!permissions.canEdit} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
              <FormField as="textarea" label="Description" name="description" rows={3} value={form.description} disabled={!permissions.canEdit} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
              <div className="grid gap-3 sm:grid-cols-3">
                <FormField as="select" label="Status" name="status" value={form.status} disabled={!permissions.canEdit} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))} options={KANBAN_COLUMNS.map((c) => ({ value: c.id, label: c.label }))} />
                <FormField as="select" label="Priority" name="priority" value={form.priority} disabled={!permissions.canEdit} onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))} options={[{ value: "low", label: "Low" }, { value: "medium", label: "Medium" }, { value: "high", label: "High" }, { value: "critical", label: "Critical" }]} />
                <FormField as="select" label="Assignee" name="assigneeId" value={form.assigneeId} disabled={!permissions.canEdit} onChange={(e) => setForm((f) => ({ ...f, assigneeId: e.target.value }))} options={[{ value: "", label: "Unassigned" }, ...members.map((m) => ({ value: m.id, label: m.name }))]} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label="Category" name="category" value={form.category} disabled={!permissions.canEdit} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} />
                <FormField label="Labels" name="labels" value={form.labels} disabled={!permissions.canEdit} onChange={(e) => setForm((f) => ({ ...f, labels: e.target.value }))} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label="Start date" name="startDate" type="date" value={form.startDate} disabled={!permissions.canEdit} onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))} />
                <FormField label="Due date" name="dueDate" type="date" value={form.dueDate} disabled={!permissions.canEdit} onChange={(e) => setForm((f) => ({ ...f, dueDate: e.target.value }))} />
              </div>
              {permissions.canEdit && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  {canDelete ? (
                    <Button type="button" size="sm" variant="ghost" className="text-danger hover:text-danger" onClick={() => setDelConfirm(true)}>
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Delete task
                    </Button>
                  ) : <span />}
                  <Button type="submit" size="sm" disabled={busy}>{busy ? "Saving…" : "Save changes"}</Button>
                </div>
              )}
            </form>

            {/* Subtasks / Checklists */}
            <div className="rounded-2xl border border-line bg-deep/45 p-4">
              <div className="mb-3 flex items-center justify-between">
                <h4 className="flex items-center gap-2 text-sm font-semibold"><CheckSquare className="h-4 w-4 text-glow" aria-hidden="true" /> Subtasks &amp; Checklist ({doneChecks}/{checklists.length})</h4>
                {checklists.length > 0 && <span className="text-xs font-semibold text-aqua">{checkPct}%</span>}
              </div>
              {checklists.length > 0 && <ProgressBar value={checkPct} showValue={false} size="sm" className="mb-3" label="Subtasks progress" />}
              <ul className="space-y-2">
                {checklists.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2 rounded-xl border border-line bg-panel/70 px-3 py-2 text-xs">
                    <button type="button" disabled={!permissions.canEdit} onClick={() => toggleSubtask(item)} className="flex flex-1 items-center gap-2 text-left cursor-pointer">
                      {item.is_completed ? <CheckSquare className="h-4 w-4 shrink-0 text-success" /> : <Square className="h-4 w-4 shrink-0 text-mist" />}
                      <span className={item.is_completed ? "text-mist line-through" : "text-frost"}>{item.title}</span>
                    </button>
                    {permissions.canEdit && (
                      <button type="button" onClick={() => removeSubtask(item)} aria-label="Remove subtask" className="text-mist hover:text-danger cursor-pointer">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              {permissions.canEdit && (
                <form onSubmit={addSubtask} className="mt-3 flex gap-2">
                  <input value={subTitle} onChange={(e) => setSubTitle(e.target.value)} placeholder="Add a subtask..." className="h-9 flex-1 rounded-xl border border-line bg-panel px-3 text-xs text-frost placeholder:text-mist/60 focus:border-glow/75 focus:outline-none" />
                  <Button type="submit" size="sm" variant="secondary"><Plus className="h-3.5 w-3.5" /> Add</Button>
                </form>
              )}
            </div>

            {/* Attachments */}
            <div className="rounded-2xl border border-line bg-deep/45 p-4">
              <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold"><Paperclip className="h-4 w-4 text-glow" aria-hidden="true" /> Attachments ({documents.length})</h4>
              {documents.length > 0 && (
                <ul className="mb-3 space-y-2">
                  {documents.map((d) => (
                    <li key={d.id} className="flex items-center justify-between gap-2 rounded-xl border border-line bg-panel/70 px-3 py-2 text-xs">
                      <span className="truncate font-medium text-frost">{d.file_name}</span>
                      <button
                        type="button"
                        onClick={() => openDocument(d.id).catch((e) => toast.error(e.message || "Download failed"))}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-electric/15 px-2 py-1 font-semibold text-glow hover:bg-electric/25 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" /> Download
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {permissions.canEdit && (
                <div className="space-y-2">
                  <FileUpload label="Attach file (PDF, Word, Image, ZIP)" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.zip" maxSizeMB={10} files={attachFiles} onChange={setAttachFiles} />
                  {attachFiles.length > 0 && <Button size="sm" disabled={busy} onClick={uploadAttachment}>{busy ? "Uploading…" : "Upload attachment"}</Button>}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT: Threaded Comments (@mentions) + Task Activity History */}
          <div className="space-y-5">
            <div className="rounded-2xl border border-line bg-deep/45 p-4">
              <h4 className="mb-3 flex items-center gap-2 text-sm font-semibold"><MessageSquare className="h-4 w-4 text-glow" aria-hidden="true" /> Discussion &amp; Comments ({comments.length})</h4>
              <div className="max-h-72 space-y-3 overflow-y-auto pr-1 scrollbar-thin">
                {topComments.length === 0 && <p className="text-xs text-mist">No comments yet. Mention teammates with @name to notify them.</p>}
                {topComments.map((c) => {
                  const author = peopleById.get(c.author_id);
                  const isOwn = c.author_id === me?.id;
                  const replies = repliesFor(c.id);
                  return (
                    <div key={c.id} className="rounded-xl border border-line bg-panel/80 p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Avatar name={author?.name || "Member"} size="sm" className="h-6 w-6 text-[10px]" />
                          <span className="font-semibold text-frost">{author?.name || "Member"}</span>
                          <span className="text-[10px] text-mist">{formatDate(c.created_at, true)}{c.is_edited ? " · edited" : ""}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {permissions.canEdit && (
                            <button type="button" onClick={() => setReplyTo(c)} title="Reply" className="text-mist hover:text-aqua cursor-pointer"><Reply className="h-3.5 w-3.5" /></button>
                          )}
                          {isOwn && (
                            <>
                              <button type="button" onClick={() => { setEditComment(c.id); setEditCommentBody(c.body); }} title="Edit" className="text-mist hover:text-glow cursor-pointer"><Pencil className="h-3.5 w-3.5" /></button>
                              <button type="button" onClick={() => removeComment(c.id)} title="Delete" className="text-mist hover:text-danger cursor-pointer"><Trash2 className="h-3.5 w-3.5" /></button>
                            </>
                          )}
                        </div>
                      </div>
                      {editComment === c.id ? (
                        <div className="mt-2 space-y-2">
                          <textarea rows={2} value={editCommentBody} onChange={(e) => setEditCommentBody(e.target.value)} className="w-full rounded-lg border border-line bg-deep p-2 text-xs text-frost" />
                          <div className="flex gap-1.5">
                            <Button size="sm" onClick={() => saveEditComment(c.id)}>Save</Button>
                            <Button size="sm" variant="ghost" onClick={() => setEditComment(null)}>Cancel</Button>
                          </div>
                        </div>
                      ) : (
                        <p className="mt-2 whitespace-pre-wrap text-frost/90">{c.body}</p>
                      )}
                      {replies.length > 0 && (
                        <div className="mt-2.5 space-y-2 border-l-2 border-glow/30 pl-3">
                          {replies.map((r) => {
                            const rAuthor = peopleById.get(r.author_id);
                            return (
                              <div key={r.id} className="rounded-lg bg-deep/70 p-2">
                                <div className="flex items-center justify-between">
                                  <span className="font-semibold text-frost">{rAuthor?.name || "Member"} <span className="font-normal text-mist">· {formatDate(r.created_at, true)}</span></span>
                                  {r.author_id === me?.id && <button type="button" onClick={() => removeComment(r.id)} className="text-mist hover:text-danger cursor-pointer"><Trash2 className="h-3 w-3" /></button>}
                                </div>
                                <p className="mt-1 whitespace-pre-wrap text-frost/90">{r.body}</p>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {permissions.canEdit && (
                <form onSubmit={postComment} className="mt-3 space-y-2">
                  {replyTo && (
                    <div className="flex items-center justify-between rounded-lg bg-electric/15 px-2.5 py-1 text-[11px] text-aqua">
                      <span>Replying to {peopleById.get(replyTo.author_id)?.name || "comment"}</span>
                      <button type="button" onClick={() => setReplyTo(null)} className="font-semibold hover:underline cursor-pointer">Cancel</button>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="inline-flex items-center gap-1 text-[10px] text-mist"><AtSign className="h-3 w-3" /> Mention:</span>
                    {people.map((p) => (
                      <button key={p.id} type="button" onClick={() => insertMention(p)} className="rounded-full border border-line bg-panel px-2 py-0.5 text-[10px] font-medium text-aqua hover:border-glow/60 cursor-pointer">
                        @{String(p.name || "").split(/\s+/)[0]}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input value={commentText} onChange={(e) => setCommentText(e.target.value)} placeholder="Write a comment or @mention..." className="h-9 flex-1 rounded-xl border border-line bg-panel px-3 text-xs text-frost placeholder:text-mist/60 focus:border-glow/75 focus:outline-none" />
                    <Button type="submit" size="sm"><Send className="h-3.5 w-3.5" /></Button>
                  </div>
                </form>
              )}
            </div>

            {/* Task Activity History */}
            <div className="rounded-2xl border border-line bg-deep/45 p-4">
              <h4 className="mb-2.5 text-sm font-semibold">Task activity history</h4>
              {activities.length === 0 ? (
                <p className="text-xs text-mist">No recorded changes yet.</p>
              ) : (
                <ul className="max-h-44 space-y-2 overflow-y-auto text-xs scrollbar-thin">
                  {activities.map((a) => (
                    <li key={a.id} className="border-l-2 border-line pl-2.5 text-mist">
                      <p className="text-frost/90">{a.summary}</p>
                      <p className="text-[10px] text-mist/75">{formatDate(a.created_at)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </Modal>

      <ConfirmationDialog
        open={delConfirm}
        onClose={() => setDelConfirm(false)}
        title="Delete this task?"
        description={`"${task.title}" along with its subtasks and comments will be permanently removed.`}
        confirmLabel="Delete task"
        tone="danger"
        onConfirm={deleteTask}
      />
    </>
  );
}

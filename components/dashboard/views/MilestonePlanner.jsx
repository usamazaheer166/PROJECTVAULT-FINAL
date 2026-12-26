"use client";

import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { AnalyticsCard } from "@/components/dashboard/Widgets";
import { MilestoneList } from "@/components/dashboard/views/Lists";
import { FormField } from "@/components/ui/FormField";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { ConfirmationDialog } from "@/components/ui/ConfirmationDialog";
import { useData } from "@/components/workspace/WorkspaceProvider";
import { api } from "@/lib/api-client/client";
import { fieldErrors } from "@/lib/api-client/uploads";

/**
 * Supervisor/admin milestone planning: create, edit, and delete milestones.
 * DB keeps weights of a project at <= 100% total (migration 033) and prevents unsafe deletes when submissions exist.
 */
export function MilestonePlanner({ projectId }) {
  const { getMilestones, getSubmissions, act } = useData();
  const milestones = getMilestones(projectId);
  const projectSubs = getSubmissions([projectId]);
  const used = milestones.reduce((s, m) => s + (m.weight || 0), 0);

  const [form, setForm] = useState({ title: "", dueDate: "", weight: "" });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({ title: "", dueDate: "", weight: "", description: "" });
  const [editErrors, setEditErrors] = useState({});

  const [deleteTarget, setDeleteTarget] = useState(null);

  const onChange = (e) => { setForm((f) => ({ ...f, [e.target.name]: e.target.value })); setErrors((er) => ({ ...er, [e.target.name]: undefined })); };

  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    if (form.title.trim().length < 3) er.title = "Give the milestone a title (at least 3 characters).";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.dueDate)) er.dueDate = "Choose a due date.";
    const weight = form.weight === "" ? undefined : Number(form.weight);
    if (weight !== undefined && (!Number.isFinite(weight) || weight < 0 || weight > 100)) er.weight = "Enter a weight between 0 and 100.";
    if (weight !== undefined && !er.weight && used + weight > 100) er.weight = `Only ${100 - used}% of the weight is left for this project.`;
    setErrors(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    const result = await act(
      () => api.post(`/projects/${projectId}/milestones`, { title: form.title.trim(), dueDate: form.dueDate, ...(weight !== undefined ? { weightPercentage: weight } : {}) }),
      { success: "Milestone added." },
    );
    setBusy(false);
    if (result.ok) setForm({ title: "", dueDate: "", weight: "" });
    else { const fe = fieldErrors(result.error); setErrors({ title: fe.title, dueDate: fe.dueDate, weight: fe.weightPercentage || (result.error?.status === 409 || result.error?.status === 422 ? result.error.message : undefined) }); }
  };

  const openEdit = (m) => {
    setEditTarget(m);
    setEditForm({ title: m.title || "", dueDate: m.dueDate || "", weight: String(m.weight ?? ""), description: m.description || "" });
    setEditErrors({});
  };

  const saveEdit = async (e) => {
    e.preventDefault();
    const er = {};
    if (editForm.title.trim().length < 3) er.title = "Title must be at least 3 characters.";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(editForm.dueDate)) er.dueDate = "Choose a valid due date.";
    const w = editForm.weight === "" ? undefined : Number(editForm.weight);
    const otherWeight = used - (editTarget?.weight || 0);
    if (w !== undefined && (!Number.isFinite(w) || w < 0 || w > 100)) er.weight = "Enter a weight between 0 and 100.";
    if (w !== undefined && !er.weight && otherWeight + w > 100) er.weight = `Only ${100 - otherWeight}% is available for this milestone.`;
    setEditErrors(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    const res = await act(
      () => api.patch(`/milestones/${editTarget.id}`, {
        title: editForm.title.trim(),
        dueDate: editForm.dueDate,
        description: editForm.description.trim() || null,
        ...(w !== undefined ? { weightPercentage: w } : {}),
      }),
      { success: "Milestone updated." }
    );
    setBusy(false);
    if (res.ok) setEditTarget(null);
    else {
      const fe = fieldErrors(res.error);
      setEditErrors({ title: fe.title, dueDate: fe.dueDate, weight: fe.weightPercentage || res.error?.message });
    }
  };

  const confirmDelete = async () => {
    const m = deleteTarget;
    setDeleteTarget(null);
    setBusy(true);
    await act(() => api.delete(`/milestones/${m.id}`), { success: `Milestone "${m.title}" deleted.` });
    setBusy(false);
  };

  const deleteSubsCount = deleteTarget ? projectSubs.filter((s) => s.milestoneId === deleteTarget.id).length : 0;

  return (
    <AnalyticsCard title="Plan milestones" description={`Students submit work against these. ${used}% of the weight is allocated.`}>
      <MilestoneList
        milestones={milestones}
        renderActions={(m) => (
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => openEdit(m)} aria-label={`Edit milestone ${m.title}`} className="rounded-lg p-1.5 text-mist hover:bg-electric/15 hover:text-aqua cursor-pointer">
              <Pencil className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => setDeleteTarget(m)} aria-label={`Delete milestone ${m.title}`} className="rounded-lg p-1.5 text-mist hover:bg-danger/15 hover:text-danger cursor-pointer">
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        )}
      />
      <form noValidate onSubmit={submit} className="mt-5 grid gap-3 border-t border-line pt-5 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-start">
        <FormField label="Title" name="title" value={form.title} onChange={onChange} error={errors.title} />
        <FormField label="Due date" name="dueDate" type="date" value={form.dueDate} onChange={onChange} error={errors.dueDate} />
        <FormField label="Weight %" name="weight" type="number" inputMode="numeric" min={0} max={100} value={form.weight} onChange={onChange} error={errors.weight} />
        <Button type="submit" className="sm:mt-6" disabled={busy}>{busy ? "Adding…" : "Add"}</Button>
      </form>

      <Modal open={Boolean(editTarget)} onClose={() => setEditTarget(null)} title="Edit milestone" description="Update title, due date, weight, or instructions.">
        <form noValidate onSubmit={saveEdit} className="space-y-4">
          <FormField label="Title" name="editTitle" value={editForm.title} onChange={(e) => setEditForm((f) => ({ ...f, title: e.target.value }))} error={editErrors.title} required />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Due date" name="editDueDate" type="date" value={editForm.dueDate} onChange={(e) => setEditForm((f) => ({ ...f, dueDate: e.target.value }))} error={editErrors.dueDate} required />
            <FormField label="Weight %" name="editWeight" type="number" inputMode="numeric" min={0} max={100} value={editForm.weight} onChange={(e) => setEditForm((f) => ({ ...f, weight: e.target.value }))} error={editErrors.weight} />
          </div>
          <FormField as="textarea" label="Description" name="editDesc" rows={3} value={editForm.description} onChange={(e) => setEditForm((f) => ({ ...f, description: e.target.value }))} />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setEditTarget(null)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save milestone"}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete milestone?"
        description={
          deleteSubsCount > 0
            ? `"${deleteTarget?.title}" has ${deleteSubsCount} linked submission(s). Deleting it may be rejected by the database if dependencies exist. Continue?`
            : `Remove "${deleteTarget?.title}" from this project plan? This action cannot be undone.`
        }
        confirmLabel="Delete milestone"
        tone="danger"
        onConfirm={confirmDelete}
      />
    </AnalyticsCard>
  );
}

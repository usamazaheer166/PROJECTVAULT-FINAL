"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarRange, CheckCircle2, Pencil, Plus } from "lucide-react";
import { AnalyticsCard, DataTable, PageHeader } from "@/components/dashboard/Widgets";
import { FilterDropdown } from "@/components/ui/Controls";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { FormField } from "@/components/ui/FormField";
import { ConfirmationDialog } from "@/components/ui/ConfirmationDialog";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/ui/States";
import { useData } from "@/components/workspace/WorkspaceProvider";
import { api } from "@/lib/api-client/client";
import { fieldErrors } from "@/lib/api-client/uploads";
import { formatDate } from "@/lib/utils";

const EMPTY = { sessionName: "", startDate: "", endDate: "", status: "upcoming" };
const STATUS_OPTS = [
  { value: "upcoming", label: "Upcoming" },
  { value: "current", label: "Current" },
  { value: "completed", label: "Completed" },
  { value: "archived", label: "Archived" },
];

export default function AdminSessions() {
  const { act } = useData();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [makeCurrent, setMakeCurrent] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get("/academic-sessions?pageSize=100");
      setItems(Array.isArray(res.data) ? res.data : []);
      setError(null);
    } catch (e) {
      setError(e?.message || "Could not load academic sessions.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    api.get("/academic-sessions?pageSize=100")
      .then((res) => { if (active) { setItems(Array.isArray(res.data) ? res.data : []); setError(null); } })
      .catch((e) => { if (active) setError(e?.message || "Could not load academic sessions."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const openCreate = () => { setForm(EMPTY); setErrors({}); setModal({ mode: "create" }); };
  const openEdit = (s) => {
    setForm({
      sessionName: s.session_name || "",
      startDate: String(s.start_date || "").slice(0, 10),
      endDate: String(s.end_date || "").slice(0, 10),
      status: s.status || "upcoming",
    });
    setErrors({});
    setModal({ mode: "edit", item: s });
  };
  const close = () => { setModal(null); setErrors({}); };
  const onChange = (e) => { setForm((f) => ({ ...f, [e.target.name]: e.target.value })); setErrors((er) => ({ ...er, [e.target.name]: undefined })); };

  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    if (form.sessionName.trim().length < 2) er.sessionName = "Enter a session name (e.g. 2026–2027).";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.startDate)) er.startDate = "Select a valid start date.";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.endDate)) er.endDate = "Select a valid end date.";
    if (!er.startDate && !er.endDate && form.endDate <= form.startDate) er.endDate = "End date must be after the start date.";
    setErrors(er);
    if (Object.keys(er).length) return;

    setBusy(true);
    const payload = {
      sessionName: form.sessionName.trim(),
      startDate: form.startDate,
      endDate: form.endDate,
      status: form.status,
    };
    const res = modal.mode === "create"
      ? await act(() => api.post("/academic-sessions", payload), { success: `Academic session "${payload.sessionName}" created.` })
      : await act(() => api.patch(`/academic-sessions/${modal.item.id}`, payload), { success: `Academic session "${payload.sessionName}" updated.` });
    setBusy(false);
    if (res.ok) {
      close();
      load();
    } else {
      setErrors((cur) => ({ ...cur, ...fieldErrors(res.error) }));
    }
  };

  const setCurrentSession = async () => {
    const s = makeCurrent;
    setMakeCurrent(null);
    const res = await act(() => api.patch(`/academic-sessions/${s.id}`, { status: "current" }), { success: `"${s.session_name}" is now the current academic session.` });
    if (res.ok) load();
  };

  const rows = useMemo(() => items.filter((s) => statusFilter === "all" || s.status === statusFilter), [items, statusFilter]);

  if (loading) return <LoadingSkeleton variant="table" />;
  if (error) return <ErrorState title="Could not load academic sessions" description={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Academic sessions"
        description="Manage FYP cohorts and academic years. Teams created by students automatically bind to the active current session."
        actions={<Button onClick={openCreate}><Plus className="h-4 w-4" aria-hidden="true" />New session</Button>}
      />

      <div className="flex justify-end">
        <FilterDropdown
          label="Status"
          value={statusFilter}
          onChange={setStatusFilter}
          className="w-full sm:w-52"
          options={[{ value: "all", label: "All statuses" }, ...STATUS_OPTS]}
        />
      </div>

      <AnalyticsCard title={`${rows.length} academic session${rows.length === 1 ? "" : "s"}`}>
        <DataTable
          caption="Academic sessions"
          rows={rows}
          empty={<EmptyState icon={CalendarRange} title="No academic sessions" description="Create a current academic session so student teams can form." action={<Button onClick={openCreate}>Create session</Button>} />}
          columns={[
            { key: "name", header: "Session", render: (s) => <span className="font-semibold">{s.session_name}</span> },
            { key: "start", header: "Start date", render: (s) => <span className="text-mist">{formatDate(s.start_date)}</span> },
            { key: "end", header: "End date", render: (s) => <span className="text-mist">{formatDate(s.end_date)}</span> },
            { key: "status", header: "Status", render: (s) => <StatusBadge status={s.status} /> },
            {
              key: "actions",
              header: "",
              className: "text-right",
              render: (s) => (
                <div className="flex justify-end gap-1">
                  {s.status !== "current" && s.status !== "archived" && (
                    <Button size="sm" variant="ghost" className="text-aqua" onClick={() => setMakeCurrent(s)}>
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />Set current
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => openEdit(s)}>
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />Edit
                  </Button>
                </div>
              ),
            },
          ]}
        />
      </AnalyticsCard>

      <Modal open={Boolean(modal)} onClose={close} title={modal?.mode === "edit" ? "Edit academic session" : "Create academic session"} description="Only one session can be marked current at a time.">
        <form noValidate onSubmit={submit} className="space-y-4">
          <FormField label="Session name" name="sessionName" value={form.sessionName} onChange={onChange} error={errors.sessionName} placeholder="e.g. 2026-2027" required />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Start date" name="startDate" type="date" value={form.startDate} onChange={onChange} error={errors.startDate} required />
            <FormField label="End date" name="endDate" type="date" value={form.endDate} onChange={onChange} error={errors.endDate} required />
          </div>
          <FormField as="select" label="Status" name="status" value={form.status} onChange={onChange} options={STATUS_OPTS} />
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={close}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? "Saving…" : modal?.mode === "edit" ? "Save changes" : "Create session"}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmationDialog
        open={Boolean(makeCurrent)}
        onClose={() => setMakeCurrent(null)}
        title="Set as current session?"
        description={makeCurrent ? `"${makeCurrent.session_name}" will become the active session for new teams and proposals. Demote any previous current session first if the database enforces a single current row.` : ""}
        confirmLabel="Set current"
        onConfirm={setCurrentSession}
      />
    </div>
  );
}

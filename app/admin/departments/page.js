"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Building2, Pencil, Plus } from "lucide-react";
import { AnalyticsCard, DataTable, PageHeader } from "@/components/dashboard/Widgets";
import { FilterDropdown, SearchBar } from "@/components/ui/Controls";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { FormField } from "@/components/ui/FormField";
import { ConfirmationDialog } from "@/components/ui/ConfirmationDialog";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/ui/States";
import { useData } from "@/components/workspace/WorkspaceProvider";
import { api } from "@/lib/api-client/client";
import { fieldErrors } from "@/lib/api-client/uploads";

const EMPTY = { departmentName: "", departmentCode: "", description: "", status: "active" };

export default function AdminDepartments() {
  const { act } = useData();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [modal, setModal] = useState(null); // { mode: "create" | "edit", item? }
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [toggleTarget, setToggleTarget] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get("/departments?pageSize=100");
      setItems(Array.isArray(res.data) ? res.data : []);
      setError(null);
    } catch (e) {
      setError(e?.message || "Could not load departments.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    api.get("/departments?pageSize=100")
      .then((res) => { if (active) { setItems(Array.isArray(res.data) ? res.data : []); setError(null); } })
      .catch((e) => { if (active) setError(e?.message || "Could not load departments."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const openCreate = () => { setForm(EMPTY); setErrors({}); setModal({ mode: "create" }); };
  const openEdit = (d) => {
    setForm({ departmentName: d.department_name || "", departmentCode: d.department_code || "", description: d.description || "", status: d.status || "active" });
    setErrors({});
    setModal({ mode: "edit", item: d });
  };
  const close = () => { setModal(null); setErrors({}); };
  const onChange = (e) => { setForm((f) => ({ ...f, [e.target.name]: e.target.value })); setErrors((er) => ({ ...er, [e.target.name]: undefined })); };

  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    if (form.departmentName.trim().length < 2) er.departmentName = "Enter a department name (at least 2 characters).";
    if (!/^[A-Za-z0-9_-]{2,20}$/.test(form.departmentCode.trim())) er.departmentCode = "Use 2–20 letters, numbers, hyphens, or underscores.";
    setErrors(er);
    if (Object.keys(er).length) return;

    setBusy(true);
    const payload = {
      departmentName: form.departmentName.trim(),
      departmentCode: form.departmentCode.trim().toUpperCase(),
      description: form.description.trim() || null,
      status: form.status,
    };
    const res = modal.mode === "create"
      ? await act(() => api.post("/departments", payload), { success: `Department ${payload.departmentCode} created.` })
      : await act(() => api.patch(`/departments/${modal.item.id}`, payload), { success: `Department ${payload.departmentCode} updated.` });
    setBusy(false);
    if (res.ok) {
      close();
      load();
    } else {
      setErrors((cur) => ({ ...cur, ...fieldErrors(res.error) }));
    }
  };

  const confirmToggle = async () => {
    const d = toggleTarget;
    setToggleTarget(null);
    const next = d.status === "active" ? "inactive" : "active";
    const res = await act(() => api.patch(`/departments/${d.id}`, { status: next }), { success: `${d.department_name} marked ${next}.` });
    if (res.ok) load();
  };

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((d) => {
      if (statusFilter !== "all" && d.status !== statusFilter) return false;
      if (!q) return true;
      return `${d.department_name} ${d.department_code} ${d.description || ""}`.toLowerCase().includes(q);
    });
  }, [items, query, statusFilter]);

  if (loading) return <LoadingSkeleton variant="table" />;
  if (error) return <ErrorState title="Could not load departments" description={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Departments"
        description="Configure academic departments available during student registration, team creation, and supervisor provisioning."
        actions={<Button onClick={openCreate}><Plus className="h-4 w-4" aria-hidden="true" />New department</Button>}
      />

      <div className="flex flex-col gap-3 sm:flex-row">
        <SearchBar value={query} onChange={setQuery} placeholder="Search by department name or code" className="flex-1" label="Search departments" />
        <FilterDropdown
          label="Status"
          value={statusFilter}
          onChange={setStatusFilter}
          className="sm:w-48"
          options={[{ value: "all", label: "All" }, { value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }]}
        />
      </div>

      <AnalyticsCard title={`${rows.length} department${rows.length === 1 ? "" : "s"}`}>
        <DataTable
          caption="Departments"
          rows={rows}
          empty={<EmptyState icon={Building2} title="No departments configured" description="Create at least one active department so students can register." action={<Button onClick={openCreate}>Create department</Button>} />}
          columns={[
            {
              key: "name",
              header: "Department",
              render: (d) => (
                <div>
                  <p className="font-semibold">{d.department_name}</p>
                  {d.description && <p className="mt-0.5 line-clamp-1 text-xs text-mist">{d.description}</p>}
                </div>
              ),
            },
            { key: "code", header: "Code", render: (d) => <span className="rounded-lg bg-electric/15 px-2 py-0.5 font-mono text-xs font-semibold text-glow">{d.department_code}</span> },
            { key: "status", header: "Status", render: (d) => <StatusBadge status={d.status} /> },
            {
              key: "actions",
              header: "",
              className: "text-right",
              render: (d) => (
                <div className="flex justify-end gap-1">
                  <Button size="sm" variant="ghost" onClick={() => openEdit(d)}><Pencil className="h-3.5 w-3.5" aria-hidden="true" />Edit</Button>
                  <Button size="sm" variant="ghost" className={d.status === "active" ? "text-danger hover:text-danger" : "text-aqua"} onClick={() => setToggleTarget(d)}>
                    {d.status === "active" ? "Deactivate" : "Activate"}
                  </Button>
                </div>
              ),
            },
          ]}
        />
      </AnalyticsCard>

      <Modal open={Boolean(modal)} onClose={close} title={modal?.mode === "edit" ? "Edit department" : "Create department"} description="Active departments appear on the registration form and team builder.">
        <form noValidate onSubmit={submit} className="space-y-4">
          <FormField label="Department name" name="departmentName" value={form.departmentName} onChange={onChange} error={errors.departmentName} placeholder="e.g. Computer Science" required />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Department code" name="departmentCode" value={form.departmentCode} onChange={onChange} error={errors.departmentCode} placeholder="e.g. CS" required />
            <FormField as="select" label="Status" name="status" value={form.status} onChange={onChange} options={[{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }]} />
          </div>
          <FormField as="textarea" label="Description" name="description" rows={3} value={form.description} onChange={onChange} error={errors.description} placeholder="Optional summary of degree tracks or FYP committee." />
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={close}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? "Saving…" : modal?.mode === "edit" ? "Save changes" : "Create department"}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmationDialog
        open={Boolean(toggleTarget)}
        onClose={() => setToggleTarget(null)}
        title={toggleTarget?.status === "active" ? "Deactivate department?" : "Activate department?"}
        description={toggleTarget ? `${toggleTarget.department_name} will be marked ${toggleTarget.status === "active" ? "inactive and hidden from new student registrations" : "active for student registration and teams"}.` : ""}
        confirmLabel={toggleTarget?.status === "active" ? "Deactivate" : "Activate"}
        tone={toggleTarget?.status === "active" ? "danger" : "primary"}
        onConfirm={confirmToggle}
      />
    </div>
  );
}

"use client";

import { useMemo, useState } from "react";
import { Ban, SlidersHorizontal, UserCheck, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { AnalyticsCard, DataTable, PageHeader } from "@/components/dashboard/Widgets";
import { FilterDropdown, SearchBar } from "@/components/ui/Controls";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { ConfirmationDialog } from "@/components/ui/ConfirmationDialog";
import { FormField } from "@/components/ui/FormField";
import { EmptyState } from "@/components/ui/States";
import { useData } from "@/components/workspace/WorkspaceProvider";
import { api } from "@/lib/api-client/client";
import { fieldErrors } from "@/lib/api-client/uploads";
import { provisionAccountAction } from "@/app/actions/auth";
import { EMAIL_PATTERN, formatDate } from "@/lib/utils";

const ROLE_TONE = { student: "blue", supervisor: "cyan", admin: "slate" };
const EMPTY = { fullName: "", email: "", departmentId: "", designation: "Lecturer", expertise: "", supervisionCapacity: "" };
const ACTIONS = {
  active: [{ to: "suspended", label: "Suspend", tone: "danger", text: "can no longer sign in or use the API until reactivated." }],
  pending: [{ to: "active", label: "Activate", tone: "primary", text: "will be able to sign in." }],
  suspended: [{ to: "active", label: "Reactivate", tone: "primary", text: "will be able to sign in again." }],
  deactivated: [{ to: "active", label: "Reactivate", tone: "primary", text: "will be able to sign in again." }],
};

export default function AdminUsers() {
  const { getUsers, getDepartments, getCurrentUser, act } = useData();
  const users = getUsers();
  const departments = getDepartments();
  const me = getCurrentUser();
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("all");
  const [status, setStatus] = useState("all");
  const [adding, setAdding] = useState(false);
  const [editingSup, setEditingSup] = useState(null);
  const [supForm, setSupForm] = useState({ designation: "", expertise: "", supervisionCapacity: "" });
  const [supErrors, setSupErrors] = useState({});
  const [toggle, setToggle] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => (role === "all" || u.role === role) && (status === "all" || u.status === status) && (!q || `${u.name} ${u.email} ${u.regNo || ""} ${u.department || ""}`.toLowerCase().includes(q)));
  }, [users, query, role, status]);

  const onChange = (e) => { setForm((f) => ({ ...f, [e.target.name]: e.target.value })); setErrors((er) => ({ ...er, [e.target.name]: undefined })); };
  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    if (form.fullName.trim().length < 3) er.fullName = "Enter the supervisor's full name.";
    if (!EMAIL_PATTERN.test(form.email.trim())) er.email = "Enter a valid university email.";
    if (!form.expertise.trim()) er.expertise = "List at least one area of expertise.";
    const capVal = form.supervisionCapacity === "" ? undefined : Number(form.supervisionCapacity);
    if (capVal !== undefined && (!Number.isInteger(capVal) || capVal < 0 || capVal > 50)) er.supervisionCapacity = "Enter a whole number between 0 and 50.";
    setErrors(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    const res = await provisionAccountAction({ role: "worker", fullName: form.fullName.trim(), email: form.email.trim(), departmentId: form.departmentId || undefined });
    if (!res?.ok) {
      setBusy(false);
      setErrors({ ...(res?.fieldErrors || {}), form: res?.message || "The supervisor account could not be created." });
      return;
    }
    const detailsPayload = { designation: form.designation, expertise: form.expertise.trim(), ...(capVal !== undefined ? { supervisionCapacity: capVal } : {}) };
    const details = await act(() => api.patch(`/users/${res.userId}`, detailsPayload), { refresh: true });
    setBusy(false);
    if (details.ok) toast.success(`Invitation sent to ${form.email.trim()}.`);
    else toast.warning("Account created and invitation sent, but supervisor details could not be saved. Edit them from the user list.");
    setAdding(false);
    setForm(EMPTY);
    setErrors({});
  };

  const openEditSup = (u) => {
    setEditingSup(u);
    setSupForm({
      designation: u.designation || "Lecturer",
      expertise: (u.expertise || []).join(", "),
      supervisionCapacity: u.capacity != null ? String(u.capacity) : "",
    });
    setSupErrors({});
  };

  const saveSupDetails = async (e) => {
    e.preventDefault();
    const er = {};
    const cap = supForm.supervisionCapacity === "" ? null : Number(supForm.supervisionCapacity);
    if (cap !== null && (!Number.isInteger(cap) || cap < 0 || cap > 50)) er.supervisionCapacity = "Enter a whole number between 0 and 50.";
    setSupErrors(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    const res = await act(
      () => api.patch(`/users/${editingSup.id}`, {
        designation: supForm.designation.trim() || null,
        expertise: supForm.expertise.trim(),
        supervisionCapacity: cap,
      }),
      { success: `Updated details for ${editingSup.name}.` }
    );
    setBusy(false);
    if (res.ok) setEditingSup(null);
    else setSupErrors((cur) => ({ ...cur, ...fieldErrors(res.error) }));
  };

  const changeStatus = async () => {
    const { user, to } = toggle;
    setToggle(null);
    await act(() => api.patch(`/users/${user.id}`, { accountStatus: to }), { success: `${user.name}: account ${to === "active" ? "activated" : to}.` });
  };

  return (
    <>
      <PageHeader title="Users" description="Students register themselves. Supervisor accounts, capacities, and account statuses are managed here." actions={<Button onClick={() => setAdding(true)}><UserPlus className="h-4 w-4" aria-hidden="true" />Add supervisor</Button>} />
      <div className="mb-5 flex flex-col gap-3 lg:flex-row">
        <SearchBar value={query} onChange={setQuery} placeholder="Search by name, email, reg. no or department" className="lg:flex-1" label="Search users" />
        <div className="grid grid-cols-2 gap-3 sm:flex">
          <FilterDropdown label="Role" value={role} onChange={setRole} className="sm:w-48" options={[{ value: "all", label: "All" }, { value: "student", label: "Students" }, { value: "supervisor", label: "Supervisors" }, { value: "admin", label: "Admins" }]} />
          <FilterDropdown label="Status" value={status} onChange={setStatus} className="sm:w-48" options={[{ value: "all", label: "All" }, { value: "active", label: "Active" }, { value: "pending", label: "Pending" }, { value: "suspended", label: "Suspended" }, { value: "deactivated", label: "Deactivated" }]} />
        </div>
      </div>
      <AnalyticsCard title={`${rows.length} users`}>
        <DataTable
          caption="Users"
          rows={rows}
          empty={<EmptyState icon={Users} title="No users match" description="Adjust the search or filters." />}
          columns={[
            { key: "name", header: "User", render: (u) => (
              <div className="flex items-center gap-3">
                <Avatar name={u.name} size="sm" className="hidden md:inline-flex" />
                <div className="min-w-0 text-right md:text-left">
                  <p className="font-semibold">{u.name}</p>
                  <p className="truncate text-xs text-mist">{u.email}</p>
                </div>
              </div>
            ) },
            { key: "role", header: "Role", render: (u) => <StatusBadge tone={ROLE_TONE[u.role]} label={u.role === "admin" ? "Admin" : u.role === "student" ? "Student" : "Supervisor"} /> },
            { key: "info", header: "Details", hideOnMobile: true, render: (u) => <span className="text-mist">{(u.role === "student" ? u.regNo : u.designation) || "—"}{u.department ? ` · ${u.department}` : ""}{u.role === "supervisor" && u.capacity != null ? ` · capacity ${u.capacity}` : ""}</span> },
            { key: "joined", header: "Joined", hideOnMobile: true, render: (u) => <span className="whitespace-nowrap text-mist">{formatDate(u.joinedAt)}</span> },
            { key: "status", header: "Account Status", render: (u) => <StatusBadge status={u.status} /> },
            { key: "actions", header: "Actions", className: "text-right", render: (u) => u.id !== me.id && (
              <div className="flex justify-end gap-1.5">
                {u.role === "supervisor" && (
                  <button type="button" onClick={() => openEditSup(u)} className="inline-flex items-center gap-1 rounded-lg border border-line bg-deep/70 px-2.5 py-1.5 text-xs font-semibold text-aqua transition-colors hover:border-glow/50 hover:bg-electric/15 cursor-pointer">
                    <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />Capacity
                  </button>
                )}
                {(ACTIONS[u.status] || []).map((a) => (
                  <button
                    key={a.to}
                    type="button"
                    onClick={() => setToggle({ user: u, ...a })}
                    title={a.tone === "danger" ? `Click to suspend ${u.name}` : `Click to reactivate ${u.name}`}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      a.tone === "danger"
                        ? "border-danger/35 bg-danger/10 text-danger hover:bg-danger/20"
                        : "border-glow/35 bg-electric/15 text-glow hover:bg-electric/25"
                    }`}
                  >
                    {a.tone === "danger" ? <Ban className="h-3.5 w-3.5" aria-hidden="true" /> : <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />}
                    {a.label}
                  </button>
                ))}
              </div>
            ) },
          ]}
        />
      </AnalyticsCard>

      <Modal open={adding} onClose={() => setAdding(false)} title="Add a supervisor" description="They'll receive an email to set their password.">
        <form noValidate onSubmit={submit} className="space-y-4">
          <FormField label="Full name" name="fullName" value={form.fullName} onChange={onChange} error={errors.fullName} required />
          <FormField label="University email" name="email" type="email" value={form.email} onChange={onChange} error={errors.email} required />
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField as="select" label="Department" name="departmentId" value={form.departmentId} onChange={onChange} options={[{ value: "", label: "Not set" }, ...departments.filter((d) => d.status === "active").map((d) => ({ value: d.id, label: d.department_name }))]} />
            <FormField as="select" label="Designation" name="designation" value={form.designation} onChange={onChange} options={["Lecturer", "Assistant Professor", "Associate Professor", "Professor"]} />
          </div>
          <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
            <FormField label="Expertise" name="expertise" value={form.expertise} onChange={onChange} error={errors.expertise} hint="Comma separated, e.g. Machine Learning, IoT" required />
            <FormField label="Capacity" name="supervisionCapacity" type="number" inputMode="numeric" min={0} max={50} value={form.supervisionCapacity} onChange={onChange} error={errors.supervisionCapacity} placeholder="e.g. 5" hint="Max teams" />
          </div>
          {errors.form && <p role="alert" className="text-sm text-danger">{errors.form}</p>}
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setAdding(false)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? "Sending invitation…" : "Add supervisor"}</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(editingSup)} onClose={() => setEditingSup(null)} title={`Edit supervisor: ${editingSup?.name || ""}`} description="Update designation, areas of expertise, and team supervision capacity.">
        <form noValidate onSubmit={saveSupDetails} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField as="select" label="Designation" name="designation" value={supForm.designation} onChange={(e) => setSupForm((f) => ({ ...f, designation: e.target.value }))} options={["Lecturer", "Assistant Professor", "Associate Professor", "Professor"]} />
            <FormField label="Supervision capacity" name="supervisionCapacity" type="number" inputMode="numeric" min={0} max={50} value={supForm.supervisionCapacity} onChange={(e) => { setSupForm((f) => ({ ...f, supervisionCapacity: e.target.value })); setSupErrors({}); }} error={supErrors.supervisionCapacity} hint="0–50 active teams (blank for unlimited)" />
          </div>
          <FormField label="Expertise" name="expertise" value={supForm.expertise} onChange={(e) => setSupForm((f) => ({ ...f, expertise: e.target.value }))} hint="Comma separated" />
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setEditingSup(null)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save changes"}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmationDialog
        open={Boolean(toggle)}
        onClose={() => setToggle(null)}
        title={toggle ? `${toggle.label} account?` : ""}
        description={toggle ? `${toggle.user.name} ${toggle.text}` : ""}
        tone={toggle?.tone || "primary"}
        confirmLabel={toggle?.label || "Confirm"}
        onConfirm={changeStatus}
      />
    </>
  );
}

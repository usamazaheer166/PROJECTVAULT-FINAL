"use client";

import { useState } from "react";
import { Pencil, UserCheck } from "lucide-react";
import { AnalyticsCard, DataTable, PageHeader } from "@/components/dashboard/Widgets";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { FormField } from "@/components/ui/FormField";
import { ConfirmationDialog } from "@/components/ui/ConfirmationDialog";
import { toast } from "sonner";
import { useData } from "@/components/workspace/WorkspaceProvider";
import { api } from "@/lib/api-client/client";
import { cn } from "@/lib/utils";

export default function AdminAssignments() {
  const { getProjects, getSupervisorLoad, getTeam, getUser, getUsers, getActiveAssignment, refresh, act } = useData();
  const projects = getProjects().filter((p) => ["approved", "in_progress", "pending", "changes_requested"].includes(p.status));
  const supervisors = getUsers("supervisor");
  const load = (id) => getSupervisorLoad(id).active;
  const cap = (s) => s.capacity;
  const [busy, setBusy] = useState(false);
  const [selection, setSelection] = useState(() => Object.fromEntries(projects.map((p) => [p.id, p.supervisorId || ""])));
  const changed = projects.filter((p) => (selection[p.id] || "") !== (p.supervisorId || ""));
  const [confirm, setConfirm] = useState(false);
  const [capTarget, setCapTarget] = useState(null);
  const [capValue, setCapValue] = useState("");
  const [capError, setCapError] = useState("");

  const openCap = (s) => {
    setCapTarget(s);
    setCapValue(s.capacity != null ? String(s.capacity) : "");
    setCapError("");
  };

  const saveCap = async (e) => {
    e.preventDefault();
    const parsed = capValue === "" ? null : Number(capValue);
    if (parsed !== null && (!Number.isInteger(parsed) || parsed < 0 || parsed > 50)) {
      setCapError("Enter a whole number between 0 and 50.");
      return;
    }
    setBusy(true);
    const res = await act(() => api.patch(`/users/${capTarget.id}`, { supervisionCapacity: parsed }), { success: `Updated capacity for ${capTarget.name}.` });
    setBusy(false);
    if (res.ok) setCapTarget(null);
  };

  return (
    <>
      <PageHeader
        title="Supervisor assignment"
        description="Match each project with a supervisor and adjust faculty supervision capacities. Changes are staged until you save them."
        actions={<Button disabled={!changed.length || busy} onClick={() => setConfirm(true)}><UserCheck className="h-4 w-4" aria-hidden="true" />Save {changed.length || ""} assignment{changed.length === 1 ? "" : "s"}</Button>}
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_350px]">
        <AnalyticsCard title="Projects">
          <DataTable
            caption="Supervisor assignments"
            rows={projects}
            columns={[
              { key: "title", header: "Project", render: (p) => (
                <div className="max-w-xs text-right md:text-left">
                  <p className="line-clamp-1 font-semibold">{p.title}</p>
                  <p className="text-xs text-mist">{getTeam(p.teamId)?.name} · {p.category}</p>
                </div>
              ) },
              { key: "status", header: "Status", render: (p) => <StatusBadge status={p.status} /> },
              { key: "supervisor", header: "Supervisor", className: "w-64", render: (p) => (
                <select
                  aria-label={`Supervisor for ${p.title}`}
                  value={selection[p.id] || ""}
                  onChange={(e) => setSelection((s) => ({ ...s, [p.id]: e.target.value }))}
                  className={cn("h-10 w-full min-w-44 rounded-xl border bg-deep/75 px-3 text-sm text-frost focus:border-glow/75 focus:outline-none", (selection[p.id] || "") !== (p.supervisorId || "") ? "border-aqua/60" : "border-line")}
                >
                  <option value="" className="bg-panel text-frost">Unassigned</option>
                  {supervisors.map((s) => (
                    <option key={s.id} value={s.id} disabled={s.status !== "active"} className="bg-panel text-frost">
                      {s.name} ({load(s.id)}{cap(s) != null ? `/${cap(s)}` : ""})
                    </option>
                  ))}
                </select>
              ) },
            ]}
          />
        </AnalyticsCard>
        <AnalyticsCard title="Supervisor load & capacity" className="h-fit">
          <ul className="space-y-5">
            {supervisors.map((s) => (
              <li key={s.id}>
                <div className="mb-1.5 flex items-center justify-between gap-2 text-sm">
                  <span className="truncate font-medium">{s.name}</span>
                  <div className="flex items-center gap-1.5">
                    {s.status !== "active" ? <StatusBadge status={s.status} /> : <span className="text-xs text-mist">{load(s.id)}{cap(s) != null ? ` of ${cap(s)}` : " active"}</span>}
                    <button type="button" onClick={() => openCap(s)} aria-label={`Edit capacity for ${s.name}`} className="rounded-md p-1 text-mist hover:bg-electric/15 hover:text-aqua cursor-pointer">
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <ProgressBar value={cap(s) ? Math.min(100, Math.round((load(s.id) / cap(s)) * 100)) : 0} showValue={false} label={`${s.name} load`} size="sm" />
                <p className="mt-1 text-[11px] text-mist">{s.expertise.join(", ") || "No expertise listed"}</p>
              </li>
            ))}
          </ul>
          <p className="mt-6 border-t border-line pt-4 text-xs text-mist">
            {projects.filter((p) => !p.supervisorId).length} project(s) without a supervisor · {changed.length} unsaved change(s)
          </p>
        </AnalyticsCard>
      </div>
      <Modal open={Boolean(capTarget)} onClose={() => setCapTarget(null)} title={`Edit capacity: ${capTarget?.name || ""}`} description="Maximum active projects this supervisor should lead.">
        <form onSubmit={saveCap} noValidate className="space-y-4">
          <FormField label="Supervision capacity" name="capacity" type="number" inputMode="numeric" min={0} max={50} value={capValue} onChange={(e) => { setCapValue(e.target.value); setCapError(""); }} error={capError} hint="Leave blank for no fixed limit." />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setCapTarget(null)}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Update capacity"}</Button>
          </div>
        </form>
      </Modal>
      <ConfirmationDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Save assignments?"
        description={changed.map((p) => `${p.title.split(":")[0]} → ${getUser(selection[p.id])?.name || "Unassigned"}`).join("; ")}
        confirmLabel="Save assignments"
        onConfirm={async () => {
          setConfirm(false);
          setBusy(true);
          let ok = 0; const failed = [];
          for (const p of changed) {
            const to = selection[p.id];
            try {
              if (to) await api.post("/supervisor-assignments", { projectId: p.id, supervisorId: to });
              else { const a = getActiveAssignment(p.id); if (a) await api.patch(`/supervisor-assignments/${a.id}`, { status: "revoked" }); }
              ok += 1;
            } catch (error) { failed.push(`${p.title.split(":")[0]}: ${error.message}`); }
          }
          await refresh();
          setBusy(false);
          if (!failed.length) toast.success(`${ok} assignment${ok === 1 ? "" : "s"} saved.`);
          else toast.error(`${ok} saved, ${failed.length} failed. ${failed[0]}`);
        }}
      />
    </>
  );
}

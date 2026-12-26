"use client";

import { useState } from "react";
import Link from "next/link";
import { Crown, Pencil, UserMinus, UserPlus, Users } from "lucide-react";
import { PageHeader } from "@/components/dashboard/Widgets";
import { TiltCard } from "@/components/effects/TiltCard";
import { SearchBar } from "@/components/ui/Controls";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { FormField } from "@/components/ui/FormField";
import { ConfirmationDialog } from "@/components/ui/ConfirmationDialog";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Pagination, usePagination } from "@/components/ui/Pagination";
import { EmptyState } from "@/components/ui/States";
import { useData } from "@/components/workspace/WorkspaceProvider";
import { api } from "@/lib/api-client/client";
import { EMAIL_PATTERN, formatDate } from "@/lib/utils";

export default function AdminTeams() {
  const { getProject, getProjects, getTeamMembers, getTeams, getUser, act } = useData();
  const [query, setQuery] = useState("");
  const [modal, setModal] = useState(null); // { kind: "rename" | "transfer" | "add", team }
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [removeTarget, setRemoveTarget] = useState(null); // { team, member }

  const q = query.trim().toLowerCase();
  const teams = getTeams().filter((t) => !q || `${t.name} ${getTeamMembers(t).map((m) => m.name).join(" ")}`.toLowerCase().includes(q));
  const pager = usePagination(teams, 9);

  const openModal = (kind, team) => {
    setError("");
    if (kind === "rename") setValue(team.name);
    else if (kind === "transfer") setValue(getTeamMembers(team).find((m) => m.id !== team.leaderId)?.id || "");
    else setValue("");
    setModal({ kind, team });
  };
  const close = () => { setModal(null); setValue(""); setError(""); };

  const submit = async (e) => {
    e.preventDefault();
    const { kind, team } = modal;
    if (kind === "rename" && value.trim().length < 3) return setError("Team name must be at least 3 characters.");
    if (kind === "add" && !EMAIL_PATTERN.test(value.trim())) return setError("Enter a valid student email.");
    if (kind === "transfer" && !value) return setError("Choose a member to become leader.");
    setBusy(true);
    let res;
    if (kind === "rename") res = await act(() => api.patch(`/teams/${team.id}`, { teamName: value.trim() }), { success: "Team renamed." });
    else if (kind === "add") res = await act(() => api.post(`/teams/${team.id}/members`, { email: value.trim() }), { success: "Member added to team." });
    else if (kind === "transfer") res = await act(() => api.post(`/teams/${team.id}/transfer-leadership`, { newLeaderId: value }), { success: "Team leadership transferred." });
    setBusy(false);
    if (res?.ok) close();
    else setError(res?.error?.message || "Action failed.");
  };

  const confirmRemove = async () => {
    const { team, member } = removeTarget;
    setRemoveTarget(null);
    setBusy(true);
    await act(() => api.delete(`/teams/${team.id}/members/${member.id}`), { success: `Removed ${member.name} from ${team.name}.` });
    setBusy(false);
  };

  return (
    <>
      <PageHeader title="Teams" description="Every registered team, its members, leadership controls, and proposed projects." />
      <SearchBar value={query} onChange={setQuery} placeholder="Search by team or member name" className="mb-5 max-w-xl" label="Search teams" />
      {!teams.length ? (
        <EmptyState icon={Users} title="No teams match" description="Try another name." />
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {pager.items.map((t) => {
              const members = getTeamMembers(t);
              const project = getProject(t.projectId);
              const others = getProjects().filter((p) => p.teamId === t.id && p.id !== t.projectId);
              return (
                <TiltCard key={t.id} as="article" className="flex flex-col p-5" max={4}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="truncate font-display text-lg font-semibold">{t.name}</h2>
                      <p className="text-xs text-mist">Since {formatDate(t.createdAt, true)} · {members.length}/4 members</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button type="button" onClick={() => openModal("rename", t)} aria-label={`Rename ${t.name}`} className="rounded-lg p-1.5 text-mist hover:bg-electric/15 hover:text-aqua cursor-pointer"><Pencil className="h-3.5 w-3.5" /></button>
                      {members.length > 1 && (
                        <button type="button" onClick={() => openModal("transfer", t)} aria-label={`Transfer leadership of ${t.name}`} className="rounded-lg p-1.5 text-mist hover:bg-electric/15 hover:text-aqua cursor-pointer"><Crown className="h-3.5 w-3.5" /></button>
                      )}
                      {members.length < 4 && (
                        <button type="button" onClick={() => openModal("add", t)} aria-label={`Add member to ${t.name}`} className="rounded-lg p-1.5 text-mist hover:bg-electric/15 hover:text-aqua cursor-pointer"><UserPlus className="h-3.5 w-3.5" /></button>
                      )}
                    </div>
                  </div>
                  <ul className="mt-4 space-y-2.5">
                    {members.map((m) => (
                      <li key={m.id} className="flex items-center gap-2.5 text-sm">
                        <Avatar name={m.name} size="sm" />
                        <span className="min-w-0 flex-1 truncate">{m.name}</span>
                        {t.leaderId === m.id ? (
                          <span className="text-[11px] font-semibold text-glow">Leader</span>
                        ) : (
                          <button type="button" onClick={() => setRemoveTarget({ team: t, member: m })} aria-label={`Remove ${m.name} from ${t.name}`} className="rounded-md p-1 text-mist hover:bg-danger/15 hover:text-danger cursor-pointer">
                            <UserMinus className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-auto space-y-2 border-t border-line pt-4">
                    {project && (
                      <Link href={`/admin/projects/${project.id}`} className="block rounded-xl bg-deep/50 p-3 hover:bg-electric/10">
                        <div className="flex items-center justify-between gap-2">
                          <span className="line-clamp-1 text-sm font-medium">{project.title.split(":")[0]}</span>
                          <StatusBadge status={project.status} />
                        </div>
                        <p className="mt-1 text-xs text-mist">{getUser(project.supervisorId)?.name || "No supervisor yet"}</p>
                      </Link>
                    )}
                    {others.map((p) => (
                      <Link key={p.id} href={`/admin/projects/${p.id}`} className="flex items-center justify-between gap-2 px-3 text-xs text-mist hover:text-frost">
                        <span className="truncate">Earlier: {p.title.split(":")[0]}</span>
                        <StatusBadge status={p.status} className="px-2 py-0.5 text-[10px]" />
                      </Link>
                    ))}
                  </div>
                </TiltCard>
              );
            })}
          </div>
          <Pagination page={pager.page} pageSize={pager.pageSize} total={pager.total} onPageChange={pager.setPage} />
        </>
      )}

      <Modal
        open={Boolean(modal)}
        onClose={close}
        title={
          modal?.kind === "rename" ? `Rename ${modal.team.name}` :
          modal?.kind === "transfer" ? `Transfer leadership: ${modal.team.name}` :
          `Add member to ${modal?.team?.name || ""}`
        }
      >
        <form onSubmit={submit} noValidate className="space-y-4">
          {modal?.kind === "transfer" ? (
            <FormField
              as="select"
              label="New leader"
              name="newLeaderId"
              value={value}
              onChange={(e) => { setValue(e.target.value); setError(""); }}
              error={error}
              options={getTeamMembers(modal.team).filter((m) => m.id !== modal.team.leaderId).map((m) => ({ value: m.id, label: `${m.name} (${m.email})` }))}
            />
          ) : (
            <FormField
              label={modal?.kind === "add" ? "Student email" : "Team name"}
              name={modal?.kind === "add" ? "email" : "teamName"}
              type={modal?.kind === "add" ? "email" : "text"}
              value={value}
              onChange={(e) => { setValue(e.target.value); setError(""); }}
              error={error}
              autoFocus
            />
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={close}>Cancel</Button>
            <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Confirm"}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmationDialog
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        title={`Remove ${removeTarget?.member?.name || ""}?`}
        description={removeTarget ? `Remove ${removeTarget.member.name} from team "${removeTarget.team.name}"?` : ""}
        confirmLabel="Remove"
        tone="danger"
        onConfirm={confirmRemove}
      />
    </>
  );
}

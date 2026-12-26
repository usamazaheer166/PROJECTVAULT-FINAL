"use client";

import { useState } from "react";
import { Crown, LogOut, Mail, Pencil, UserMinus, UserPlus, Users } from "lucide-react";
import { AnalyticsCard, PageHeader } from "@/components/dashboard/Widgets";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { ConfirmationDialog } from "@/components/ui/ConfirmationDialog";
import { FormField } from "@/components/ui/FormField";
import { EmptyState } from "@/components/ui/States";
import { useData } from "@/components/workspace/WorkspaceProvider";
import { api } from "@/lib/api-client/client";
import { EMAIL_PATTERN, formatDate } from "@/lib/utils";

const MAX_MEMBERS = 4;

export default function StudentTeam() {
  const { getCurrentUser, getProject, getTeamForStudent, getTeamMembers, getUser, act } = useData();
  const me = getCurrentUser();
  const team = getTeamForStudent(me.id);
  const members = getTeamMembers(team);
  const project = getProject(team?.projectId);
  const isLeader = Boolean(team && team.leaderId === me.id);

  const [modal, setModal] = useState(null); // "add" | "create" | "rename" | "transfer" | null
  const [field, setField] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [removeTarget, setRemoveTarget] = useState(null);

  const close = () => { setModal(null); setField(""); setError(""); };

  const openModal = (kind) => {
    setError("");
    if (kind === "rename" && team) setField(team.name);
    else if (kind === "transfer") setField(members.find((m) => m.id !== team?.leaderId)?.id || "");
    else setField("");
    setModal(kind);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (modal === "add" && !EMAIL_PATTERN.test(field.trim())) return setError("Enter your teammate's university email.");
    if ((modal === "create" || modal === "rename") && field.trim().length < 3) return setError("Team names need at least 3 characters.");
    if (modal === "transfer" && !field) return setError("Select a teammate to become the new leader.");
    setBusy(true);
    let result;
    if (modal === "add") {
      result = await act(() => api.post(`/teams/${team.id}/members`, { email: field.trim() }), { success: "Teammate added to your team." });
    } else if (modal === "create") {
      result = await act(() => api.post("/teams", { teamName: field.trim() }), { success: "Team created. You are the team leader." });
    } else if (modal === "rename") {
      result = await act(() => api.patch(`/teams/${team.id}`, { teamName: field.trim() }), { success: "Team name updated." });
    } else if (modal === "transfer") {
      result = await act(() => api.post(`/teams/${team.id}/transfer-leadership`, { newLeaderId: field }), { success: "Team leadership transferred." });
    }
    setBusy(false);
    if (result?.ok) close();
    else setError(result?.error?.message || "That didn't work. Try again.");
  };

  const confirmRemove = async () => {
    const member = removeTarget;
    setRemoveTarget(null);
    setBusy(true);
    const self = member.id === me.id;
    await act(
      () => api.delete(`/teams/${team.id}/members/${member.id}`),
      { success: self ? "You have left the team." : `${member.name} was removed from the team.` }
    );
    setBusy(false);
  };

  const otherMembers = members.filter((m) => m.id !== team?.leaderId);

  return (
    <>
      <PageHeader
        title="Team"
        description="Teams have up to four members. The leader submits proposals, renames the team, and manages membership."
        actions={
          <>
            {!team && <Button variant="secondary" onClick={() => openModal("create")}><Users className="h-4 w-4" aria-hidden="true" />Create team</Button>}
            {isLeader && (
              <>
                <Button variant="secondary" onClick={() => openModal("rename")}><Pencil className="h-4 w-4" aria-hidden="true" />Rename</Button>
                {otherMembers.length > 0 && (
                  <Button variant="secondary" onClick={() => openModal("transfer")}><Crown className="h-4 w-4" aria-hidden="true" />Transfer lead</Button>
                )}
                <Button onClick={() => openModal("add")} disabled={members.length >= MAX_MEMBERS}><UserPlus className="h-4 w-4" aria-hidden="true" />Add member</Button>
              </>
            )}
            {team && !isLeader && (
              <Button variant="ghost" className="text-danger hover:text-danger" onClick={() => setRemoveTarget(me)}>
                <LogOut className="h-4 w-4" aria-hidden="true" />Leave team
              </Button>
            )}
          </>
        }
      />
      {!team ? (
        <EmptyState icon={Users} title="You're not in a team yet" description="Create a team, then invite classmates by email." action={<Button onClick={() => openModal("create")}>Create team</Button>} />
      ) : (
        <div className="grid gap-6 xl:grid-cols-3">
          <AnalyticsCard title="Team information" className="h-fit">
            <dl className="space-y-4 text-sm">
              <div><dt className="text-xs text-mist">Team name</dt><dd className="mt-1 font-display text-xl font-semibold">{team.name}</dd></div>
              <div><dt className="text-xs text-mist">Leader</dt><dd className="mt-1">{getUser(team.leaderId)?.name}</dd></div>
              <div><dt className="text-xs text-mist">Project</dt><dd className="mt-1">{project?.title || "No project yet"}</dd></div>
              <div><dt className="text-xs text-mist">Created</dt><dd className="mt-1">{formatDate(team.createdAt)}</dd></div>
              <div><dt className="text-xs text-mist">Capacity</dt><dd className="mt-1">{members.length} of {MAX_MEMBERS} members</dd></div>
            </dl>
          </AnalyticsCard>
          <AnalyticsCard title="Members" className="xl:col-span-2">
            <ul className="grid gap-3 sm:grid-cols-2">
              {members.map((m) => (
                <li key={m.id} className="flex items-center gap-3 rounded-2xl border border-line bg-deep/40 p-4">
                  <Avatar name={m.name} />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                      <span className="truncate">{m.name}</span>
                      {team.leaderId === m.id && <span className="rounded-full bg-electric/15 px-2 py-0.5 text-[11px] text-glow">Leader</span>}
                      {m.id === me.id && <span className="text-[11px] text-mist">(you)</span>}
                    </p>
                    <p className="text-xs text-mist">{m.regNo || "—"} · {m.department || "—"}</p>
                    <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-glow"><Mail className="h-3 w-3" aria-hidden="true" />{m.email}</p>
                  </div>
                  {isLeader && m.id !== team.leaderId && (
                    <button
                      type="button"
                      onClick={() => setRemoveTarget(m)}
                      aria-label={`Remove ${m.name} from team`}
                      className="rounded-lg p-2 text-mist hover:bg-danger/15 hover:text-danger cursor-pointer"
                    >
                      <UserMinus className="h-4 w-4" />
                    </button>
                  )}
                </li>
              ))}
              {isLeader && Array.from({ length: Math.max(0, MAX_MEMBERS - members.length) }, (_, i) => (
                <li key={`slot-${i}`}>
                  <button type="button" onClick={() => openModal("add")} className="flex h-full min-h-20 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-line-strong text-sm text-mist hover:border-glow/60 hover:text-frost cursor-pointer">
                    <UserPlus className="h-4 w-4" aria-hidden="true" /> Invite a member
                  </button>
                </li>
              ))}
            </ul>
          </AnalyticsCard>
        </div>
      )}
      <Modal
        open={Boolean(modal)}
        onClose={close}
        title={
          modal === "add" ? "Add a team member" :
          modal === "rename" ? "Rename team" :
          modal === "transfer" ? "Transfer team leadership" : "Create a team"
        }
        description={
          modal === "add" ? "They must be a registered student in your department. They are added to the team right away." :
          modal === "rename" ? "Choose a clear name for your project team." :
          modal === "transfer" ? "The chosen member will become the team leader and take over proposal & membership controls." :
          "You'll become the team leader."
        }
      >
        <form onSubmit={submit} noValidate className="space-y-5">
          {modal === "transfer" ? (
            <FormField
              as="select"
              label="New team leader"
              name="newLeaderId"
              value={field}
              onChange={(e) => { setField(e.target.value); setError(""); }}
              error={error}
              options={otherMembers.map((m) => ({ value: m.id, label: `${m.name} (${m.email})` }))}
            />
          ) : (
            <FormField
              label={modal === "add" ? "Member email" : "Team name"}
              name={modal === "add" ? "memberEmail" : "teamName"}
              type={modal === "add" ? "email" : "text"}
              value={field}
              onChange={(e) => { setField(e.target.value); setError(""); }}
              error={error}
              autoFocus
            />
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={close}>Cancel</Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Working…" : modal === "add" ? "Add member" : modal === "rename" ? "Save name" : modal === "transfer" ? "Transfer leadership" : "Create team"}
            </Button>
          </div>
        </form>
      </Modal>
      <ConfirmationDialog
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        title={removeTarget?.id === me.id ? "Leave this team?" : `Remove ${removeTarget?.name || ""}?`}
        description={
          removeTarget?.id === me.id
            ? "You will no longer be an active member of this team."
            : `${removeTarget?.name} will be removed from ${team?.name}. Re-adding a removed member requires an administrator.`
        }
        confirmLabel={removeTarget?.id === me.id ? "Leave team" : "Remove member"}
        tone="danger"
        onConfirm={confirmRemove}
      />
    </>
  );
}

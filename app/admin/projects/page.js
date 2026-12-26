"use client";

import { useState } from "react";
import { PageHeader } from "@/components/dashboard/Widgets";
import { ProjectsBrowser } from "@/components/dashboard/views/ProjectsBrowser";
import { ConfirmationDialog } from "@/components/ui/ConfirmationDialog";
import { FormField } from "@/components/ui/FormField";
import { useData } from "@/components/workspace/WorkspaceProvider";
import { api } from "@/lib/api-client/client";

const ACTION_COPY = {
  approve: { title: "Approve this proposal?", label: "Approve", tone: "primary", success: "Proposal approved." },
  request_revision: { title: "Request proposal revisions?", label: "Request changes", tone: "primary", success: "Revision request recorded." },
  reject: { title: "Reject this proposal?", label: "Reject", tone: "danger", success: "Proposal rejected." },
};

export default function AdminProjects() {
  const { getProjects, act } = useData();
  const [pending, setPending] = useState(null); // { project, action }
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  const close = () => { setPending(null); setReason(""); setError(""); };
  const confirm = async () => {
    const needsComment = pending.action === "reject" || pending.action === "request_revision";
    if (needsComment && reason.trim().length < 10) return setError("Give the team a reason (at least 10 characters).");
    const { project, action } = pending;
    close();
    await act(
      () => api.post(`/projects/${project.id}/review`, { decision: action, comments: reason.trim() || undefined }),
      { success: ACTION_COPY[action].success }
    );
  };

  return (
    <>
      <PageHeader title="Projects" description="Every proposal and project in this session. Approve, request changes, or reject proposals waiting in the queue." />
      <ProjectsBrowser
        projects={getProjects()}
        basePath="/admin/projects"
        defaultView="table"
        renderActions={(p) =>
          p.status === "pending" ? (
            <div className="flex justify-end gap-1">
              <button type="button" onClick={() => setPending({ project: p, action: "approve" })} className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-aqua hover:bg-aqua/10 cursor-pointer">Approve</button>
              <button type="button" onClick={() => setPending({ project: p, action: "request_revision" })} className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-glow hover:bg-electric/10 cursor-pointer">Changes</button>
              <button type="button" onClick={() => setPending({ project: p, action: "reject" })} className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-danger hover:bg-danger/10 cursor-pointer">Reject</button>
            </div>
          ) : (
            <span className="text-xs text-mist">—</span>
          )
        }
      />
      <ConfirmationDialog
        open={Boolean(pending)}
        onClose={close}
        onConfirm={confirm}
        title={pending ? ACTION_COPY[pending.action].title : ""}
        description={
          pending
            ? `“${pending.project.title}” ${
                pending.action === "approve"
                  ? "will move to supervisor assignment."
                  : pending.action === "request_revision"
                    ? "will be returned to the team so they can edit and resubmit it."
                    : "will be returned to the team as rejected."
              }`
            : ""
        }
        confirmLabel={pending ? ACTION_COPY[pending.action].label : ""}
        tone={pending ? ACTION_COPY[pending.action].tone : "primary"}
      >
        {(pending?.action === "reject" || pending?.action === "request_revision") && (
          <FormField
            as="textarea"
            className="mt-4"
            label={pending.action === "reject" ? "Reason for rejection" : "Requested changes"}
            name="reason"
            rows={3}
            value={reason}
            onChange={(e) => { setReason(e.target.value); setError(""); }}
            error={error}
          />
        )}
      </ConfirmationDialog>
    </>
  );
}

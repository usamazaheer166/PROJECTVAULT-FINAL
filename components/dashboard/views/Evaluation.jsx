"use client";

import { useState } from "react";
import { CheckCircle2, ClipboardCheck, Send } from "lucide-react";
import { AnalyticsCard, DataTable } from "@/components/dashboard/Widgets";
import { FormField } from "@/components/ui/FormField";
import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { ConfirmationDialog } from "@/components/ui/ConfirmationDialog";
import { EmptyState } from "@/components/ui/States";
import { useData } from "@/components/workspace/WorkspaceProvider";
import { api } from "@/lib/api-client/client";
import { fieldErrors } from "@/lib/api-client/uploads";
import { EVALUATION_CRITERIA } from "@/lib/ui-constants";
import { formatDate } from "@/lib/utils";

const criteria = EVALUATION_CRITERIA;
const MAX = criteria.reduce((s, c) => s + c.max, 0);

export function gradeFor(total, max = MAX) {
  const pct = (total / max) * 100;
  if (pct >= 85) return "A";
  if (pct >= 75) return "B+";
  if (pct >= 65) return "B";
  if (pct >= 55) return "C";
  return "F";
}

/**
 * Rubric-based evaluation form with live total and grade.
 * Supports:
 *  - 1-click "Publish marks to student" (auto-starts approved projects -> records evaluation -> releases to team)
 *  - "Save for Admin review" (records staff-only so Admin or Supervisor can approve & release from the table)
 *  - Both Final and per-Milestone evaluations (with milestone selector when type === "milestone").
 */
export function EvaluationForm({ projects, evaluations }) {
  const { act, getMilestones } = useData();
  const [projectId, setProjectId] = useState(projects[0]?.id || "");
  const [type, setType] = useState("final");
  const projectMilestones = projectId ? getMilestones(projectId) : [];
  const [milestoneId, setMilestoneId] = useState("");
  const activeMilestoneId = type === "milestone" ? (projectMilestones.some((m) => m.id === milestoneId) ? milestoneId : projectMilestones[0]?.id || "") : null;

  const selectedProject = projects.find((p) => p.id === projectId);
  const existing = evaluations.find(
    (e) => e.projectId === projectId && e.type === type && (type === "final" || e.milestoneId === activeMilestoneId)
  );

  const [drafts, setDrafts] = useState({});
  const key = `${projectId}:${type}:${activeMilestoneId || "final"}`;
  const draft = drafts[key] || { scores: existing?.scores || {}, comments: existing?.comments || "" };
  const [errors, setErrors] = useState({});
  const [confirmMode, setConfirmMode] = useState(null); // "publish" | "staff" | null
  const [release, setRelease] = useState(false);
  const [busy, setBusy] = useState(false);
  const locked = Boolean(existing?.released);

  const total = criteria.reduce((s, c) => s + (Number(draft.scores[c.key]) || 0), 0);
  const update = (patch) => setDrafts((d) => ({ ...d, [key]: { ...draft, ...patch } }));

  const validate = () => {
    const e = {};
    if (type === "milestone" && !activeMilestoneId) e.milestoneId = "Create a milestone on this project before recording a milestone evaluation.";
    criteria.forEach((c) => {
      const v = draft.scores[c.key];
      if (v === undefined || v === "" || Number(v) < 0 || Number(v) > c.max || !Number.isFinite(Number(v))) e[c.key] = `Enter 0–${c.max}`;
    });
    if (draft.comments.trim().length < 15) e.comments = "Add an evaluation comment (at least 15 characters).";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const record = async (autoRelease) => {
    setBusy(true);
    const scores = Object.fromEntries(criteria.map((c) => [c.key, Number(draft.scores[c.key])]));
    const body = { scores, comments: draft.comments.trim() };

    const result = await act(
      async () => {
        // If project is still in "approved" status, transparently transition it to "in_progress" so evaluation is permitted.
        if (selectedProject?.dbProjectStatus === "approved" || selectedProject?.status === "approved") {
          await api.post(`/projects/${projectId}/status`, { status: "in_progress" });
        }
        const saved = existing
          ? await api.patch(`/evaluations/${existing.id}`, body)
          : await api.post("/evaluations", {
              ...body,
              projectId,
              evaluationType: type,
              ...(type === "milestone" ? { milestoneId: activeMilestoneId } : {}),
            });
        if (autoRelease && saved?.data?.id) {
          await api.post(`/evaluations/${saved.data.id}/release`);
        }
        return saved;
      },
      {
        success: autoRelease
          ? "Marks published! Students, supervisor, and admin can now view the grade."
          : existing
          ? "New evaluation revision saved for staff/admin review."
          : "Evaluation saved for Admin/Supervisor approval. Release it anytime from the table below.",
      }
    );

    setBusy(false);
    if (result.ok) setDrafts((d) => { const n = { ...d }; delete n[key]; return n; });
    else setErrors((er) => ({ ...er, ...fieldErrors(result.error) }));
  };

  const releaseNow = async () => {
    setBusy(true);
    await act(() => api.post(`/evaluations/${existing.id}/release`), { success: "Evaluation released to the team." });
    setBusy(false);
  };

  if (!projects.length) return <EmptyState icon={ClipboardCheck} title="Nothing to evaluate yet" description="Projects you supervise will appear here once they reach evaluation." />;

  return (
    <div className="grid gap-6 xl:grid-cols-[1.4fr_minmax(0,1fr)]">
      <AnalyticsCard title="Project evaluation" description="Publish marks directly to students in one click, or save for Admin approval first.">
        <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
          <FormField as="select" label="Project" name="projectId" value={projectId} onChange={(e) => { setProjectId(e.target.value); setErrors({}); }} options={projects.map((p) => ({ value: p.id, label: p.title }))} />
          <FormField as="select" label="Evaluation" name="evaluationType" value={type} onChange={(e) => { setType(e.target.value); setErrors({}); }} options={[{ value: "final", label: "Final" }, { value: "milestone", label: "Milestone" }]} />
        </div>
        {type === "milestone" && (
          <div className="mt-4">
            <FormField
              as="select"
              label="Milestone to evaluate"
              name="milestoneId"
              value={activeMilestoneId || ""}
              onChange={(e) => { setMilestoneId(e.target.value); setErrors({}); }}
              error={errors.milestoneId}
              options={projectMilestones.length ? projectMilestones.map((m) => ({ value: m.id, label: `${m.title} (${m.weight}%)` })) : [{ value: "", label: "No milestones yet" }]}
            />
          </div>
        )}
        {locked && <p role="status" className="mt-4 rounded-xl border border-glow/25 bg-electric/10 px-3 py-2 text-sm text-mist">This evaluation has been published to the team and can no longer be changed.</p>}
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {criteria.map((c) => (
            <FormField
              key={`${key}-${c.key}`}
              label={`${c.label} (/${c.max})`}
              name={`score_${c.key}`}
              type="number"
              inputMode="numeric"
              min={0}
              max={c.max}
              disabled={locked}
              value={draft.scores[c.key] ?? ""}
              onChange={(e) => update({ scores: { ...draft.scores, [c.key]: e.target.value } })}
              error={errors[c.key]}
            />
          ))}
        </div>
        <FormField as="textarea" className="mt-4" label="Evaluation comments" name="comments" rows={4} disabled={locked} value={draft.comments} onChange={(e) => update({ comments: e.target.value })} error={errors.comments} />
        <div className="mt-5 flex flex-wrap gap-2.5">
          <Button disabled={locked || busy} onClick={() => validate() && setConfirmMode("publish")}>
            <Send className="h-4 w-4" aria-hidden="true" />
            {existing ? "Update & release to student" : "Publish marks to student"}
          </Button>
          <Button variant="secondary" disabled={locked || busy} onClick={() => validate() && setConfirmMode("staff")}>
            {existing ? "Save new revision" : "Save for Admin approval"}
          </Button>
          {existing && !existing.released && (
            <Button variant="outline" disabled={busy} onClick={() => setRelease(true)}>
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Release to team
            </Button>
          )}
        </div>
      </AnalyticsCard>
      <AnalyticsCard title="Evaluation summary" className="h-fit xl:sticky xl:top-24">
        <p className="text-xs text-mist">Total</p>
        <p className="font-display text-5xl font-semibold tabular-nums">{total}<span className="text-xl text-mist">/{MAX}</span></p>
        <p className="mt-2 text-sm">Provisional grade <span className="ml-1 rounded-lg bg-electric/20 px-2 py-0.5 font-display font-semibold text-aqua">{gradeFor(total)}</span></p>
        <div className="mt-6 space-y-3">
          {criteria.map((c) => (
            <ProgressBar key={c.key} label={c.label} value={Math.round(((Number(draft.scores[c.key]) || 0) / c.max) * 100)} size="sm" />
          ))}
        </div>
        {existing && <p className="mt-5 text-xs text-mist">Revision {existing.revision} · {formatDate(existing.evaluatedAt)} · <StatusBadge status={existing.status} className="ml-1" /></p>}
      </AnalyticsCard>
      <ConfirmationDialog
        open={Boolean(confirmMode)}
        onClose={() => setConfirmMode(null)}
        title={confirmMode === "publish" ? "Publish marks directly to student?" : existing ? "Save a new revision?" : "Save for Admin approval?"}
        description={
          confirmMode === "publish"
            ? `Total ${total}/${MAX} (Grade ${gradeFor(total)}). Marks will be saved and immediately released to the student team, supervisor, and admin. Released marks cannot be edited.`
            : `Total ${total}/${MAX} (Grade ${gradeFor(total)}). Saved for staff/admin review — you or an Admin can approve & release it to the student anytime.`
        }
        confirmLabel={confirmMode === "publish" ? "Publish marks" : "Save"}
        onConfirm={() => { const mode = confirmMode; setConfirmMode(null); record(mode === "publish"); }}
      />
      <ConfirmationDialog
        open={release}
        onClose={() => setRelease(false)}
        title="Release to the team?"
        description="The team will see these marks and comments. A released evaluation can't be edited or withdrawn."
        confirmLabel="Release"
        onConfirm={() => { setRelease(false); releaseNow(); }}
      />
    </div>
  );
}

export function EvaluationTable({ evaluations, allowRelease = false }) {
  const { getProject, getUser, evaluationTotal, act } = useData();
  const [target, setTarget] = useState(null);
  const [busy, setBusy] = useState(false);

  const releaseRow = async () => {
    if (!target) return;
    setBusy(true);
    await act(() => api.post(`/evaluations/${target.id}/release`), { success: "Evaluation approved and released to the student team!" });
    setBusy(false);
    setTarget(null);
  };

  const columns = [
    { key: "project", header: "Project", render: (e) => <span className="font-semibold">{getProject(e.projectId)?.title.split(":")[0]}</span> },
    { key: "evaluator", header: "Evaluator", render: (e) => <span className="text-mist">{getUser(e.evaluatorId)?.name}</span> },
    { key: "marks", header: "Marks", render: (e) => <span className="font-display font-semibold tabular-nums">{evaluationTotal(e)}/{MAX}</span> },
    { key: "grade", header: "Grade", render: (e) => <span className="font-display font-semibold text-aqua">{gradeFor(evaluationTotal(e))}</span> },
    { key: "status", header: "Status", render: (e) => <StatusBadge status={e.status} /> },
    { key: "comments", header: "Supervisor comments", className: "max-w-sm", render: (e) => <span className="line-clamp-2 text-mist">{e.comments}</span> },
    { key: "date", header: "Date", hideOnMobile: true, render: (e) => <span className="whitespace-nowrap text-mist">{formatDate(e.evaluatedAt)}</span> },
    ...(allowRelease
      ? [
          {
            key: "actions",
            header: "Action",
            className: "text-right",
            render: (e) =>
              !e.released ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setTarget(e)}
                  className="inline-flex items-center gap-1 rounded-lg border border-glow/35 bg-electric/15 px-2.5 py-1.5 text-xs font-semibold text-glow transition-colors hover:bg-electric/25 cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Approve &amp; Release
                </button>
              ) : (
                <span className="text-xs font-medium text-success">Published</span>
              ),
          },
        ]
      : []),
  ];
  return (
    <>
      <DataTable columns={columns} rows={evaluations} caption="Evaluations" empty={<EmptyState icon={ClipboardCheck} title="No evaluations yet" />} />
      <ConfirmationDialog
        open={Boolean(target)}
        onClose={() => setTarget(null)}
        title="Approve & release marks to student?"
        description={target ? `Students will immediately see ${evaluationTotal(target)}/${MAX} (Grade ${gradeFor(evaluationTotal(target))}) and comments.` : ""}
        confirmLabel="Approve & Release"
        onConfirm={releaseRow}
      />
    </>
  );
}

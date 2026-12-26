"use client";

import { useState } from "react";
import { ClipboardCheck } from "lucide-react";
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
 * Product decision (the database has NO draft state): an evaluation is saved as an immutable, STAFF-ONLY revision
 * ("Record evaluation"); students see nothing until the evaluator explicitly releases it ("Release to team"). Editing a
 * recorded evaluation saves a NEW revision (the API inserts the next row); a released evaluation cannot be changed.
 */
export function EvaluationForm({ projects, evaluations }) {
  const { act } = useData();
  const [projectId, setProjectId] = useState(projects[0]?.id || "");
  const [type, setType] = useState("final");
  const existing = evaluations.find((e) => e.projectId === projectId && e.type === type);
  const [drafts, setDrafts] = useState({});
  const key = `${projectId}:${type}`;
  const draft = drafts[key] || { scores: existing?.scores || {}, comments: existing?.comments || "" };
  const [errors, setErrors] = useState({});
  const [confirm, setConfirm] = useState(false);
  const [release, setRelease] = useState(false);
  const [busy, setBusy] = useState(false);
  const locked = Boolean(existing?.released);

  const total = criteria.reduce((s, c) => s + (Number(draft.scores[c.key]) || 0), 0);
  const update = (patch) => setDrafts((d) => ({ ...d, [key]: { ...draft, ...patch } }));

  const validate = () => {
    const e = {};
    criteria.forEach((c) => {
      const v = draft.scores[c.key];
      if (v === undefined || v === "" || Number(v) < 0 || Number(v) > c.max || !Number.isFinite(Number(v))) e[c.key] = `Enter 0–${c.max}`;
    });
    if (draft.comments.trim().length < 15) e.comments = "Add an evaluation comment (at least 15 characters).";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const record = async () => {
    setBusy(true);
    const scores = Object.fromEntries(criteria.map((c) => [c.key, Number(draft.scores[c.key])]));
    const body = { scores, comments: draft.comments.trim() };
    const result = await act(
      () => (existing ? api.patch(`/evaluations/${existing.id}`, body) : api.post("/evaluations", { ...body, projectId, evaluationType: type })),
      { success: existing ? "New evaluation revision recorded." : "Evaluation recorded. It stays staff-only until you release it." },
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
      <AnalyticsCard title="Project evaluation" description="Marks are out of the maximum shown for each criterion.">
        <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
          <FormField as="select" label="Project" name="projectId" value={projectId} onChange={(e) => { setProjectId(e.target.value); setErrors({}); }} options={projects.map((p) => ({ value: p.id, label: p.title }))} />
          <FormField as="select" label="Evaluation" name="evaluationType" value={type} onChange={(e) => { setType(e.target.value); setErrors({}); }} options={[{ value: "final", label: "Final" }, { value: "milestone", label: "Milestone" }]} />
        </div>
        {locked && <p role="status" className="mt-4 rounded-xl border border-glow/25 bg-electric/10 px-3 py-2 text-sm text-mist">This evaluation has been released to the team and can no longer be changed.</p>}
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
        <div className="mt-5 flex flex-wrap gap-2">
          <Button disabled={locked || busy} onClick={() => validate() && setConfirm(true)}>{existing ? "Save new revision" : "Record evaluation"}</Button>
          {existing && !existing.released && <Button variant="secondary" disabled={busy} onClick={() => setRelease(true)}>Release to team</Button>}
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
        open={confirm}
        onClose={() => setConfirm(false)}
        title={existing ? "Save a new revision?" : "Record this evaluation?"}
        description={`Total ${total}/${MAX}, grade ${gradeFor(total)}. It is saved as an immutable revision and stays visible to staff only until you release it to the team.`}
        confirmLabel={existing ? "Save revision" : "Record"}
        onConfirm={() => { setConfirm(false); record(); }}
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

export function EvaluationTable({ evaluations }) {
  const { getProject, getUser, evaluationTotal } = useData();
  const columns = [
    { key: "project", header: "Project", render: (e) => <span className="font-semibold">{getProject(e.projectId)?.title.split(":")[0]}</span> },
    { key: "evaluator", header: "Evaluator", render: (e) => <span className="text-mist">{getUser(e.evaluatorId)?.name}</span> },
    { key: "marks", header: "Marks", render: (e) => <span className="font-display font-semibold tabular-nums">{evaluationTotal(e)}/{MAX}</span> },
    { key: "grade", header: "Grade", render: (e) => <span className="font-display font-semibold text-aqua">{gradeFor(evaluationTotal(e))}</span> },
    { key: "status", header: "Status", render: (e) => <StatusBadge status={e.status} /> },
    { key: "comments", header: "Supervisor comments", className: "max-w-sm", render: (e) => <span className="line-clamp-2 text-mist">{e.comments}</span> },
    { key: "date", header: "Date", hideOnMobile: true, render: (e) => <span className="whitespace-nowrap text-mist">{formatDate(e.evaluatedAt)}</span> },
  ];
  return <DataTable columns={columns} rows={evaluations} caption="Evaluations" empty={<EmptyState icon={ClipboardCheck} title="No evaluations yet" />} />;
}

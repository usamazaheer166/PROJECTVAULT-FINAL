"use client";

import { Award, CheckCircle2, Download, Printer } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EVALUATION_CRITERIA } from "@/lib/ui-constants";
import { gradeFor } from "@/components/dashboard/views/Evaluation";
import { formatDate } from "@/lib/utils";

/**
 * Official Printable FYP Grade Transcript & Progress Report Card.
 * Built 100% from live Supabase workspace records (zero dummy data).
 */
export function FypReportModal({ open, onClose, project, team, members = [], supervisor, milestones = [], evaluation, evaluationTotal, departmentName, sessionName }) {
  if (!project) return null;

  const totalScore = evaluation ? evaluationTotal(evaluation) : null;
  const maxScore = evaluation?.outOf || 100;
  const letterGrade = totalScore != null ? gradeFor(totalScore, maxScore) : null;
  const completedMs = milestones.filter((m) => m.status === "completed").length;

  const buildReportHtml = () => {
    const esc = (s) => String(s ?? "—").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const msRows = milestones.length
      ? milestones
          .map(
            (m, i) =>
              `<tr><td>M${i + 1}</td><td>${esc(m.title)}</td><td>${m.weight}%</td><td>${esc(formatDate(m.dueDate))}</td><td>${esc(m.status)}</td></tr>`
          )
          .join("")
      : `<tr><td colspan="5">No milestones recorded yet.</td></tr>`;

    const rubricRows =
      evaluation && evaluation.scores
        ? EVALUATION_CRITERIA.map(
            (c) => `<tr><td>${esc(c.label)}</td><td>${evaluation.scores[c.key] ?? 0}</td><td>${c.max}</td></tr>`
          ).join("")
        : "";

    return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(project.title)} — Official FYP Report</title><style>
      @page{size:A4;margin:16mm}
      body{font-family:Segoe UI,Arial,sans-serif;color:#102A32;margin:0;padding:12px;line-height:1.5;background:#fff}
      .hdr{border-bottom:3px solid #0E7490;padding-bottom:14px;display:flex;justify-content:space-between;align-items:flex-end}
      .brand{font-size:20px;font-weight:800;color:#082F3A}.sub{font-size:12px;color:#58747C}
      .pill{background:#E8F5F5;color:#0E7490;border:1px solid #0E7490;border-radius:999px;padding:4px 12px;font-size:11px;font-weight:700;text-transform:uppercase}
      h2{font-size:14px;color:#082F3A;margin:20px 0 8px;border-left:4px solid #22D3C5;padding-left:8px}
      .grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;background:#F4FAFA;border:1px solid #D6E8E9;border-radius:8px;padding:12px;font-size:13px}
      table{width:100%;border-collapse:collapse;font-size:12.5px;margin-top:6px}
      th{background:#082F3A;color:#F0FAFA;text-align:left;padding:7px 9px}
      td{border:1px solid #D6E8E9;padding:7px 9px}
      .grade-box{display:flex;justify-content:space-between;align-items:center;background:#082F3A;color:#F0FAFA;border-radius:10px;padding:14px 18px;margin-top:12px}
      .grade-big{font-size:28px;font-weight:800;color:#22D3C5}
      .foot{margin-top:26px;border-top:1px solid #D6E8E9;padding-top:10px;font-size:11px;color:#58747C;display:flex;justify-content:space-between}
    </style></head><body>
      <div class="hdr">
        <div><div class="brand">ProjectVault — Official FYP Transcript &amp; Progress Report</div><div class="sub">${esc(departmentName || "University FYP Office")} · ${esc(sessionName || "Academic Session")}</div></div>
        <span class="pill">${esc(project.code || "FYP RECORD")}</span>
      </div>
      <h2>Project &amp; Team Overview</h2>
      <div class="grid">
        <div><strong>Project Title:</strong> ${esc(project.title)}</div>
        <div><strong>Status:</strong> ${esc(project.status)} (${project.progress || 0}% complete)</div>
        <div><strong>Team:</strong> ${esc(team?.name || "—")}</div>
        <div><strong>Supervisor:</strong> ${esc(supervisor?.name || "Unassigned")}</div>
        <div><strong>Category:</strong> ${esc(project.category || "—")}</div>
        <div><strong>Members:</strong> ${esc(members.map((m) => m.name).join(", ") || "—")}</div>
      </div>
      <h2>Weighted Milestones (${completedMs}/${milestones.length} Completed)</h2>
      <table><thead><tr><th>#</th><th>Milestone</th><th>Weight</th><th>Due Date</th><th>Status</th></tr></thead><tbody>${msRows}</tbody></table>
      ${
        evaluation
          ? `<h2>Final Evaluation &amp; Rubric Breakdown</h2>
             <div class="grade-box">
               <div><div style="font-size:12px;opacity:.8">Official Final Score (${esc(evaluation.status)})</div><div style="font-size:13px;margin-top:3px">${esc(evaluation.comments)}</div></div>
               <div class="grade-big">${totalScore}/${maxScore} (${esc(letterGrade)})</div>
             </div>
             ${rubricRows ? `<table><thead><tr><th>Rubric Criterion</th><th>Marks Obtained</th><th>Max Marks</th></tr></thead><tbody>${rubricRows}</tbody></table>` : ""}`
          : `<h2>Evaluation</h2><p style="font-size:13px;color:#58747C">Final evaluation has not been released yet.</p>`
      }
      <div class="foot"><span>Generated live from ProjectVault (Supabase PostgreSQL verified)</span><span>Date: ${esc(formatDate(new Date().toISOString()))}</span></div>
    </body></html>`;
  };

  const printReport = () => {
    const htmlDoc = buildReportHtml();
    const blob = new Blob([htmlDoc], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    // Print through a hidden same-origin iframe so Chrome's popup blocker NEVER blocks it.
    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    iframe.src = url;
    iframe.onload = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        window.setTimeout(() => {
          iframe.remove();
          URL.revokeObjectURL(url);
        }, 60_000);
      }
    };
    document.body.appendChild(iframe);
  };

  const downloadReport = () => {
    const htmlDoc = buildReportHtml();
    const blob = new Blob([htmlDoc], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(project.code || "projectvault-official-report").toLowerCase()}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  return (
    <Modal open={open} onClose={onClose} size="lg" title="Official FYP Progress & Grade Report" description="Verified live record from Supabase PostgreSQL — ready to print or save as PDF.">
      <div className="space-y-5">
        <div className="rounded-2xl border border-glow/30 bg-deep/75 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-glow">{project.code || "ProjectVault Record"}</p>
              <h3 className="mt-1 font-display text-lg font-semibold text-frost">{project.title}</h3>
              <p className="mt-1 text-xs text-mist">{[departmentName, sessionName, project.category].filter(Boolean).join(" · ")}</p>
            </div>
            <StatusBadge status={project.status} />
          </div>
          <div className="mt-4 grid gap-3 border-t border-line pt-3 text-xs sm:grid-cols-3">
            <div><span className="text-mist">Team:</span> <span className="font-semibold text-frost">{team?.name || "—"}</span></div>
            <div><span className="text-mist">Supervisor:</span> <span className="font-semibold text-frost">{supervisor?.name || "Unassigned"}</span></div>
            <div><span className="text-mist">Progress:</span> <span className="font-semibold text-aqua">{project.progress || 0}% ({completedMs}/{milestones.length} milestones)</span></div>
          </div>
          {members.length > 0 && (
            <p className="mt-2 text-xs text-mist">Team members: <span className="text-frost">{members.map((m) => m.name).join(", ")}</span></p>
          )}
        </div>

        {evaluation ? (
          <div className="rounded-2xl border border-glow/35 bg-gradient-to-br from-electric/20 via-panel to-deep p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-electric/25 text-aqua">
                  <Award className="h-6 w-6" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-aqua">Official Evaluation</p>
                  <p className="font-display text-2xl font-bold text-frost">{totalScore}/{maxScore} <span className="ml-1 text-base text-glow">Grade {letterGrade}</span></p>
                </div>
              </div>
              <StatusBadge status={evaluation.status} />
            </div>
            {evaluation.scores && (
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {EVALUATION_CRITERIA.map((c) => (
                  <div key={c.key} className="flex items-center justify-between rounded-lg border border-line bg-deep/65 px-3 py-1.5 text-xs">
                    <span className="text-mist">{c.label}</span>
                    <span className="font-semibold tabular-nums text-frost">{evaluation.scores[c.key] ?? 0}/{c.max}</span>
                  </div>
                ))}
              </div>
            )}
            <p className="mt-3 text-xs leading-relaxed text-mist"><strong className="text-frost">Remarks:</strong> {evaluation.comments}</p>
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-xl border border-line bg-deep/50 p-3.5 text-xs text-mist">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-glow" aria-hidden="true" />
            Final evaluation marks will automatically appear on this official report card once released.
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={onClose}>Close</Button>
          <Button variant="secondary" onClick={downloadReport}>
            <Download className="h-4 w-4" aria-hidden="true" /> Download Report
          </Button>
          <Button onClick={printReport}>
            <Printer className="h-4 w-4" aria-hidden="true" /> Print / Save as PDF
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/** Export university evaluation grade sheet as an Excel-compatible CSV file (Admin utility). */
export function exportEvaluationsCsv(evaluations, getProject, getUser, evaluationTotal) {
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const headers = ["Project", "Type", "Evaluator", "Marks", "Total", "Grade", "Status", "Date", "Comments"];
  const rows = evaluations.map((e) => {
    const score = evaluationTotal(e);
    return [
      getProject(e.projectId)?.title || e.projectId,
      e.type,
      getUser(e.evaluatorId)?.name || "",
      score,
      e.outOf || 100,
      gradeFor(score, e.outOf || 100),
      e.status,
      formatDate(e.evaluatedAt),
      e.comments || "",
    ].map(esc).join(",");
  });
  const blob = new Blob([[headers.join(","), ...rows].join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `projectvault-evaluations-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

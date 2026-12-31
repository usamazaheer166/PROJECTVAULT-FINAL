"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { BriefcaseBusiness, ClipboardCheck, FileUp, Flag, FolderKanban, GraduationCap, LayoutDashboard, MessageSquareText, ShieldCheck, Users } from "lucide-react";
import { AreaChart } from "@/components/charts/Charts";
import { Tabs } from "@/components/ui/Controls";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { LogoMark } from "@/components/ui/Logo";
import { ACTIVITY_SERIES, STUDENT_PROGRESS_SERIES } from "@/lib/fixtures/marketing-preview-data";
import { getMilestones, getProject, getProjects, getSubmissions, getUser, countBy } from "@/lib/fixtures/marketing-preview-selectors";
import { cn, formatDate } from "@/lib/utils";

const projects = getProjects();
const statusCounts = countBy(projects, "status");

// Preview content per role, derived from the same centralized mock data the dashboards use.
const PREVIEWS = {
  student: {
    who: "Usman Tariq",
    nav: ["Dashboard", "My projects", "Team", "Milestones", "Feedback"],
    stats: [
      { label: "Project progress", value: "62%" },
      { label: "Milestones done", value: "3 / 6" },
      { label: "Next deadline", value: "15 Dec" },
    ],
    chart: { title: "Progress against plan", labels: STUDENT_PROGRESS_SERIES.labels, series: [{ name: "Actual", data: STUDENT_PROGRESS_SERIES.actual }, { name: "Planned", data: STUDENT_PROGRESS_SERIES.planned }], max: 80 },
    list: { title: "Milestones", rows: getMilestones("p-01").slice(1, 5).map((m) => ({ id: m.id, primary: m.title, secondary: formatDate(m.dueDate), status: m.status })) },
  },
  supervisor: {
    who: "Dr. Imran Qureshi",
    nav: ["Dashboard", "Assigned projects", "Submissions", "Evaluations"],
    stats: [
      { label: "Assigned projects", value: "4" },
      { label: "Awaiting review", value: "2" },
      { label: "Students", value: "7" },
    ],
    chart: { title: "Reviews this year", labels: ACTIVITY_SERIES.labels, series: [{ name: "Reviews", data: ACTIVITY_SERIES.reviews }] },
    list: { title: "Recent submissions", rows: getSubmissions(["p-01", "p-05"]).slice(0, 4).map((s) => ({ id: s.id, primary: s.title, secondary: getProject(s.projectId).title.split(":")[0], status: s.status })) },
  },
  admin: {
    who: "Prof. Nadia Rehman",
    nav: ["Dashboard", "Users", "Projects", "Assignments", "Monitoring"],
    stats: [
      { label: "Active projects", value: String((statusCounts.in_progress || 0) + (statusCounts.approved || 0)) },
      { label: "Pending proposals", value: String(statusCounts.pending || 0) },
      { label: "Supervisors", value: "5" },
    ],
    chart: { title: "Submissions and reviews", labels: ACTIVITY_SERIES.labels, series: [{ name: "Submissions", data: ACTIVITY_SERIES.submissions }, { name: "Reviews", data: ACTIVITY_SERIES.reviews }] },
    list: { title: "Proposals in queue", rows: projects.filter((p) => ["pending", "changes_requested"].includes(p.status)).map((p) => ({ id: p.id, primary: p.title.split(":")[0], secondary: getUser(p.supervisorId)?.name || "Unassigned", status: p.status })) },
  },
};

const NAV_ICONS = [LayoutDashboard, FolderKanban, Users, Flag, MessageSquareText];
const TABS = [
  { value: "student", label: "Student", icon: <GraduationCap className="h-4 w-4" aria-hidden="true" /> },
  { value: "supervisor", label: "Supervisor", icon: <BriefcaseBusiness className="h-4 w-4" aria-hidden="true" /> },
  { value: "admin", label: "Admin", icon: <ShieldCheck className="h-4 w-4" aria-hidden="true" /> },
];

export function DashboardPreview() {
  const [role, setRole] = useState("student");
  const reduce = useReducedMotion();
  const data = PREVIEWS[role];

  return (
    <div>
      <div className="mb-5 flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs tabs={TABS} value={role} onChange={setRole} layoutId="preview-role" />
        <p className="text-xs text-mist">Illustrative product preview using fictional sample data. Authenticated portals load real Supabase data.</p>
      </div>

      <div className="relative rounded-[22px] border border-line-strong bg-gradient-to-b from-raised/70 to-deep/90 p-2 shadow-[0_40px_120px_-30px_rgb(14_116_144/0.48)]">
        <div className="flex items-center gap-1.5 px-3 py-2" aria-hidden="true">
          <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
          <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
          <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
          <span className="ml-3 rounded-md bg-night/60 px-3 py-0.5 text-[11px] text-mist">projectvault.app/{role}/dashboard</span>
        </div>
        <div className="flex overflow-hidden rounded-2xl bg-board">
          <aside className="sidebar-dark hidden w-48 shrink-0 border-r p-3 md:block" aria-hidden="true">
            <div className="mb-5 flex items-center gap-2 px-1 pt-1 text-[var(--pv-sb-text)]">
              <LogoMark className="h-7 w-7" />
              <span className="font-display text-sm font-semibold">ProjectVault</span>
            </div>
            <ul className="space-y-1">
              {data.nav.map((label, i) => {
                const I = NAV_ICONS[i] || FileUp;
                return (
                  <li key={label} className={cn("flex items-center gap-2 rounded-lg px-2 py-2 text-xs", i === 0 ? "[background:var(--pv-sb-active-bg)] text-[var(--pv-sb-active-text)] ring-1 ring-inset ring-[var(--pv-sb-active-border)]" : "text-[var(--pv-sb-muted)]")}>
                    <I className="h-3.5 w-3.5" />
                    {label}
                  </li>
                );
              })}
            </ul>
          </aside>

          <AnimatePresence mode="wait">
            <motion.div
              key={role}
              className="min-w-0 flex-1 p-4 sm:p-5"
              initial={reduce ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? undefined : { opacity: 0, y: -8 }}
              transition={{ duration: 0.3 }}
            >
              <p className="text-xs text-mist">Welcome back</p>
              <p className="font-display text-lg font-semibold">{data.who}</p>
              <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
                {data.stats.map((s) => (
                  <div key={s.label} className="rounded-xl border border-line bg-panel/70 p-3">
                    <p className="text-[11px] leading-tight text-mist">{s.label}</p>
                    <p className="mt-1.5 font-display text-lg font-semibold sm:text-xl">{s.value}</p>
                  </div>
                ))}
              </div>
              <div className="mt-3 grid gap-3 lg:grid-cols-[1.5fr_minmax(0,1fr)]">
                <div className="rounded-xl border border-line bg-panel/50 p-3 sm:p-4">
                  <p className="mb-2 text-xs font-semibold">{data.chart.title}</p>
                  <AreaChart labels={data.chart.labels} series={data.chart.series} max={data.chart.max} height={190} ariaLabel={data.chart.title} />
                </div>
                <div className="rounded-xl border border-line bg-panel/50 p-3 sm:p-4">
                  <p className="mb-3 flex items-center gap-2 text-xs font-semibold">
                    <ClipboardCheck className="h-3.5 w-3.5 text-glow" aria-hidden="true" />
                    {data.list.title}
                  </p>
                  <ul className="space-y-2.5">
                    {data.list.rows.map((r) => (
                      <li key={r.id} className="flex items-center justify-between gap-3 rounded-lg bg-deep/60 px-3 py-2">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium">{r.primary}</p>
                          <p className="truncate text-[11px] text-mist">{r.secondary}</p>
                        </div>
                        <StatusBadge status={r.status} className="px-2 py-0.5 text-[10px]" />
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

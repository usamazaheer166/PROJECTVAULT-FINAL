"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, CalendarClock, FileUp, MessageSquareText, ClipboardCheck, UserCheck, FilePlus2 } from "lucide-react";
import { TiltCard } from "@/components/effects/TiltCard";
import { AnimatedCounter } from "@/components/ui/AnimatedCounter";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { AvatarStack } from "@/components/ui/Avatar";
import { Pagination, usePagination } from "@/components/ui/Pagination";
import { useData } from "@/components/workspace/WorkspaceProvider";
import { staggerContainer, staggerItem } from "@/lib/animations";
import { cn, formatDate } from "@/lib/utils";

export function PageHeader({ title, description, actions }) {
  return (
    <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold sm:text-[28px]">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm text-mist">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** Animated grid container: children should be <StatGridItem>. */
const COLS = { 3: "xl:grid-cols-3", 4: "xl:grid-cols-4", 5: "xl:grid-cols-5" };

export function StatGrid({ children, className, cols = 4 }) {
  const reduce = useReducedMotion();
  return (
    <motion.div className={cn("grid grid-cols-1 gap-4 min-[420px]:grid-cols-2", COLS[cols], className)} variants={reduce ? undefined : staggerContainer} initial="hidden" animate="visible">
      {children}
    </motion.div>
  );
}

export function StatCard({ label, value, suffix, icon: IconComp, trend, hint }) {
  return (
    <motion.div variants={staggerItem} className="min-w-0">
      <TiltCard className="h-full p-5" max={5}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-mist">{label}</p>
            <p className="mt-2 font-display text-[28px] font-semibold leading-none tabular-nums">
              <AnimatedCounter value={value} suffix={suffix} />
            </p>
          </div>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#D6A66B] via-[#B58B61] to-[#7E5735] text-[#211C18] shadow-[0_8px_22px_-4px_rgb(181_139_97/0.65)]">
            <IconComp className="h-5 w-5" aria-hidden="true" />
          </span>
        </div>
        {(trend || hint) && (
          <p className="mt-4 text-xs text-mist">
            {trend && <span className="mr-1.5 font-semibold text-aqua">{trend}</span>}
            {hint}
          </p>
        )}
      </TiltCard>
    </motion.div>
  );
}

/** Generic analytics / content panel. */
export function AnalyticsCard({ title, description, action, children, className, bodyClassName }) {
  return (
    <section className={cn("surface min-w-0 rounded-2xl p-5 sm:p-6", className)}>
      {(title || action) && (
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            {title && <h2 className="text-base font-semibold">{title}</h2>}
            {description && <p className="mt-0.5 text-xs text-mist">{description}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

export function PanelLink({ href, children = "View all" }) {
  return (
    <Link href={href} className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-glow hover:bg-electric/10 hover:text-aqua">
      {children}
      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
    </Link>
  );
}

export function ProjectCard({ project, href }) {
  const { getTeam, getTeamMembers, getUser } = useData();
  const team = getTeam(project.teamId);
  const members = getTeamMembers(team);
  const supervisor = getUser(project.supervisorId);
  return (
    <TiltCard as="article" className="flex h-full flex-col p-5" max={4}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <StatusBadge status={project.status} />
        {project.delayed && <StatusBadge status="delayed" label="Behind schedule" />}
      </div>
      <h3 className="font-display text-[15px] font-semibold leading-snug">
        <Link href={href} className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none">
          {project.title}
        </Link>
      </h3>
      <p className="mt-2 line-clamp-2 text-sm text-mist">{project.abstract}</p>
      <p className="mt-3 text-xs text-glow">{project.category}</p>
      <div className="mt-auto pt-5">
        <ProgressBar value={project.progress} label="Progress" size="sm" />
        <div className="mt-4 flex items-center justify-between gap-3">
          <AvatarStack names={members.map((m) => m.name)} />
          <span className="truncate text-xs text-mist">{supervisor ? supervisor.name : "Supervisor not assigned"}</span>
        </div>
      </div>
    </TiltCard>
  );
}

/**
 * Responsive table: real <table> from md up, stacked cards on small screens.
 * columns: [{ key, header, render?, className?, hideOnMobile? }]
 */
export function DataTable({ columns, rows, rowKey = "id", caption, empty, pageSize = 10, paginate = true }) {
  const pager = usePagination(rows, pageSize);
  const visibleRows = paginate ? pager.items : rows;
  if (!rows.length) return empty || null;
  return (
    <div>
      <div className="hidden overflow-x-auto scrollbar-thin md:block">
        <table className="w-full min-w-[640px] text-left text-sm">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead>
            <tr className="border-b border-line text-xs text-mist">
              {columns.map((c) => (
                <th key={c.key} scope="col" className={cn("px-4 pb-3 font-medium first:pl-0", c.className)}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row) => (
              <tr key={row[rowKey]} className="border-b border-line/60 transition-colors last:border-0 hover:bg-electric/[0.06]">
                {columns.map((c) => (
                  <td key={c.key} className={cn("px-4 py-3.5 align-middle first:pl-0", c.className)}>
                    {c.render ? c.render(row) : row[c.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="space-y-3 md:hidden">
        {visibleRows.map((row) => (
          <li key={row[rowKey]} className="rounded-xl border border-line bg-deep/50 p-4">
            <dl className="space-y-2.5">
              {columns.filter((c) => !c.hideOnMobile).map((c) => (
                <div key={c.key} className="flex items-start justify-between gap-4 text-sm">
                  <dt className="shrink-0 text-xs text-mist">{c.header}</dt>
                  <dd className="min-w-0 break-words text-right [&_.line-clamp-1]:line-clamp-2">{c.render ? c.render(row) : row[c.key]}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
      {paginate && <Pagination page={pager.page} pageSize={pager.pageSize} total={pager.total} onPageChange={pager.setPage} />}
    </div>
  );
}

const ACTIVITY_ICONS = { submission: FileUp, feedback: MessageSquareText, evaluation: ClipboardCheck, assignment: UserCheck, proposal: FilePlus2, deadline: CalendarClock };

export function ActivityTimeline({ items }) {
  const { getUser } = useData();
  return (
    <ol className="relative space-y-5 before:absolute before:bottom-2 before:left-[17px] before:top-2 before:w-px before:bg-gradient-to-b before:from-glow/50 before:to-transparent">
      {items.map((a) => {
        const IconComp = ACTIVITY_ICONS[a.type] || FileUp;
        const actor = getUser(a.actorId);
        return (
          <li key={a.id} className="relative flex gap-3.5">
            <span className="relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line-strong bg-panel text-glow">
              <IconComp className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 pt-0.5">
              <p className="text-sm">
                <span className="font-semibold">{actor?.name}</span> <span className="text-mist">{a.message}</span>
              </p>
              <p className="mt-0.5 text-xs text-mist/80">{formatDate(a.createdAt)}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

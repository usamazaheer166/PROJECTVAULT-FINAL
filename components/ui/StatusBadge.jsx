import { cn, titleCase } from "@/lib/utils";

// Deep Ocean semantic status tones: success = done/approved, info/teal = active, warn = waiting, danger = blocked.
const TONES = {
  cyan: "bg-success/14 text-success ring-success/30",
  blue: "bg-electric/15 text-glow ring-glow/30",
  amber: "bg-warn/14 text-warn ring-warn/30",
  rose: "bg-danger/14 text-danger ring-danger/30",
  slate: "bg-frost/5 text-mist ring-line",
};

export const STATUS_TONE = {
  approved: "cyan", completed: "cyan", accepted: "cyan", active: "cyan", finalized: "cyan", approval: "cyan", current: "cyan",
  in_progress: "blue", submitted: "blue", under_review: "blue", comment: "blue", assigned: "blue", new: "blue", upcoming: "blue",
  pending: "amber", changes_requested: "amber", revision_requested: "amber", draft: "amber", revision: "amber", unassigned: "amber", read: "amber",
  rejected: "rose", overdue: "rose", inactive: "slate", delayed: "rose", archived: "slate",
  suspended: "rose", deactivated: "slate", released: "cyan", recorded: "blue", cancelled: "slate",
};

const LABELS = { recorded: "Recorded (staff only)", released: "Released to student", in_progress: "In progress", changes_requested: "Changes requested", under_review: "Under review", revision_requested: "Revision requested", approval: "Approved", revision: "Revision", comment: "Comment" };

export function StatusBadge({ status, label, tone, className }) {
  const t = tone || STATUS_TONE[status] || "slate";
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset", TONES[t], className)}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      {label || LABELS[status] || titleCase(status)}
    </span>
  );
}

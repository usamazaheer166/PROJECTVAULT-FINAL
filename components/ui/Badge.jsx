import { cn } from "@/lib/utils";

const TONES = {
  violet: "bg-electric/15 text-glow ring-glow/30",
  cyan: "bg-aqua/14 text-aqua ring-aqua/30",
  amber: "bg-warn/14 text-warn ring-warn/30",
  rose: "bg-danger/14 text-danger ring-danger/30",
  slate: "bg-frost/5 text-mist ring-line",
  outline: "bg-transparent text-frost ring-line-strong",
};

/** General-purpose pill badge for tags, roles, counters, and metadata. */
export function Badge({ children, tone = "violet", dot = false, className }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset", TONES[tone] || TONES.slate, className)}>
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />}
      {children}
    </span>
  );
}

import { CircleAlert, Inbox } from "lucide-react";
import { cn } from "@/lib/utils";

export function EmptyState({ icon: IconComp = Inbox, title, description, action, className }) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-strong px-6 py-12 text-center", className)}>
      <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-electric/12 text-glow ring-1 ring-glow/25">
        <IconComp className="h-6 w-6" aria-hidden="true" />
      </span>
      <h3 className="text-base font-semibold">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-sm text-mist">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ title = "This section couldn't load", description = "Check your connection and try again.", onRetry, className }) {
  return (
    <div role="alert" className={cn("flex flex-col items-center rounded-2xl border border-danger/30 bg-danger/5 px-6 py-10 text-center", className)}>
      <CircleAlert className="mb-3 h-8 w-8 text-danger" aria-hidden="true" />
      <h3 className="font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-mist">{description}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="mt-4 rounded-lg border border-line-strong px-4 py-2 text-sm font-semibold hover:bg-white/5">
          Try again
        </button>
      )}
    </div>
  );
}

/** Skeleton blocks for dashboard routes (used by loading.js files). */
export function LoadingSkeleton({ variant = "dashboard" }) {
  if (variant === "table") {
    return (
      <div className="surface rounded-2xl p-5" aria-busy="true" aria-label="Loading">
        <div className="skeleton mb-5 h-9 w-64 rounded-lg" />
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="skeleton mb-3 h-12 rounded-lg" />
        ))}
      </div>
    );
  }
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading">
      <div className="skeleton h-28 rounded-2xl" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="skeleton h-28 rounded-2xl" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="skeleton h-72 rounded-2xl lg:col-span-2" />
        <div className="skeleton h-72 rounded-2xl" />
      </div>
    </div>
  );
}

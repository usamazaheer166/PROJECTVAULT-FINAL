"use client";

import { forwardRef } from "react";
import { cn } from "@/lib/utils";

const BASE_CONTROL =
  "w-full rounded-xl border border-line bg-deep/75 px-3.5 text-sm text-frost placeholder:text-mist/55 transition-[border-color,box-shadow,background-color] duration-200 focus:outline-none focus:border-glow/75 focus:bg-deep focus:shadow-[0_0_0_4px_rgb(214_166_107/0.20)]";

export const Input = forwardRef(function Input({ className, ...props }, ref) {
  return <input ref={ref} className={cn(BASE_CONTROL, "h-11", className)} {...props} />;
});

export const Textarea = forwardRef(function Textarea({ className, ...props }, ref) {
  return <textarea ref={ref} className={cn(BASE_CONTROL, "min-h-28 py-3 leading-relaxed", className)} {...props} />;
});

export const Select = forwardRef(function Select({ className, options, children, ...props }, ref) {
  return (
    <select ref={ref} className={cn(BASE_CONTROL, "h-11 cursor-pointer pr-9", className)} {...props}>
      {children ||
        options?.map((opt) => (
          <option key={opt.value ?? opt} value={opt.value ?? opt} className="bg-panel text-frost">
            {opt.label ?? opt}
          </option>
        ))}
    </select>
  );
});

export function DashboardCard({ title, description, action, children, className }) {
  return (
    <section className={cn("surface min-w-0 rounded-2xl p-5 sm:p-6", className)}>
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            {title && <h2 className="font-display text-base font-semibold">{title}</h2>}
            {description && <p className="mt-0.5 text-xs text-mist">{description}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function ChartContainer({ title, description, action, children, className }) {
  return (
    <DashboardCard title={title} description={description} action={action} className={className}>
      <div className="w-full overflow-x-auto scrollbar-thin">{children}</div>
    </DashboardCard>
  );
}

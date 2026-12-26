"use client";

import { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";

const CONTROL =
  "w-full rounded-xl border bg-deep/75 px-3.5 text-sm text-frost placeholder:text-mist/55 transition-[border-color,box-shadow,background-color] duration-200 focus:outline-none focus:border-glow/75 focus:bg-deep focus:shadow-[0_0_0_4px_rgb(214_166_107/0.20)]";

/**
 * Label + control + hint/error wrapper. `as` selects input | textarea | select | password.
 * Errors are announced via aria-describedby / aria-invalid.
 */
export function FormField({ label, name, as = "input", error, hint, required, className, children, options, ...props }) {
  const id = useId();
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  const controlClass = cn(CONTROL, error ? "border-danger/70" : "border-line");
  const shared = { id, name, "aria-invalid": Boolean(error), "aria-describedby": describedBy, required, ...props };

  let control;
  if (as === "textarea") control = <textarea className={cn(controlClass, "min-h-28 py-3 leading-relaxed")} {...shared} />;
  else if (as === "select")
    control = (
      <select className={cn(controlClass, "h-11 cursor-pointer appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2216%22 height=%2216%22 fill=%22none%22 stroke=%22%23a8b8d0%22 stroke-width=%222%22><path d=%22m4 6 4 4 4-4%22/></svg>')] bg-[position:right_0.9rem_center] bg-no-repeat pr-9")} {...shared}>
        {children ||
          options?.map((opt) => (
            <option key={opt.value ?? opt} value={opt.value ?? opt} className="bg-panel text-frost">
              {opt.label ?? opt}
            </option>
          ))}
      </select>
    );
  else if (as === "password") control = <PasswordControl className={controlClass} {...shared} />;
  else control = <input className={cn(controlClass, "h-11")} {...shared} />;

  return (
    <div className={cn("space-y-1.5", className)}>
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-frost/90">
          {label}
          {required && <span className="ml-0.5 text-aqua" aria-hidden="true">*</span>}
        </label>
      )}
      {control}
      {error ? (
        <p id={`${id}-error`} className="text-xs font-medium text-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-mist/80">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function PasswordControl({ className, ...props }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input type={visible ? "text" : "password"} className={cn(className, "h-11 pr-11")} {...props} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-mist hover:bg-white/5 hover:text-frost"
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

export function Checkbox({ label, className, ...props }) {
  return (
    <label className={cn("inline-flex cursor-pointer items-center gap-2.5 text-sm text-mist select-none", className)}>
      <input type="checkbox" className="h-4 w-4 cursor-pointer rounded border-line-strong bg-deep accent-electric" {...props} />
      {label}
    </label>
  );
}

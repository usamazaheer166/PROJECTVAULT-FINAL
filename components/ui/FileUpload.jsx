"use client";

import { useId, useRef, useState } from "react";
import { CloudUpload, FileText, X } from "lucide-react";
import { cn } from "@/lib/utils";

const DEFAULT_ACCEPT = ".pdf,.doc,.docx,.zip,.pptx";

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Drag-and-drop file picker with client-side type/size checks.
 * Files stay in the browser; uploading is a backend integration point.
 */
export function FileUpload({ label = "Upload document", accept = DEFAULT_ACCEPT, maxSizeMB = 20, multiple = false, files, onChange, error, hint }) {
  const id = useId();
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState("");
  const allowed = accept.split(",").map((s) => s.trim().toLowerCase());

  const addFiles = (list) => {
    const incoming = Array.from(list || []);
    const valid = [];
    for (const file of incoming) {
      const ext = `.${file.name.split(".").pop().toLowerCase()}`;
      if (!allowed.includes(ext)) {
        setLocalError(`${file.name} isn't an accepted type. Use ${allowed.join(", ")}.`);
        continue;
      }
      if (file.size > maxSizeMB * 1024 * 1024) {
        setLocalError(`${file.name} is larger than ${maxSizeMB} MB.`);
        continue;
      }
      valid.push(file);
    }
    if (valid.length) {
      setLocalError("");
      onChange(multiple ? [...files, ...valid] : valid.slice(0, 1));
    }
  };

  const shownError = error || localError;

  return (
    <div className="space-y-2">
      <span id={`${id}-label`} className="block text-sm font-medium text-frost/90">{label}</span>
      <div
        role="button"
        tabIndex={0}
        aria-labelledby={`${id}-label`}
        aria-describedby={`${id}-help`}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), inputRef.current?.click())}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files); }}
        className={cn(
          "group flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-8 text-center transition-colors",
          dragging ? "border-aqua bg-aqua/10" : shownError ? "border-danger/60 bg-danger/5" : "border-line-strong bg-deep/50 hover:border-glow/60 hover:bg-electric/5"
        )}
      >
        <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-electric/15 text-glow ring-1 ring-glow/25 transition-transform group-hover:-translate-y-0.5">
          <CloudUpload className="h-5 w-5" aria-hidden="true" />
        </span>
        <p className="text-sm font-medium">
          <span className="text-glow">Choose a file</span> or drag it here
        </p>
        <p id={`${id}-help`} className="mt-1 text-xs text-mist">
          {hint || `${allowed.join(", ").toUpperCase()} up to ${maxSizeMB} MB`}
        </p>
        <input ref={inputRef} type="file" className="sr-only" accept={accept} multiple={multiple} onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} tabIndex={-1} />
      </div>
      {shownError && <p className="text-xs font-medium text-danger" role="alert">{shownError}</p>}
      {files.length > 0 && (
        <ul className="space-y-2">
          {files.map((file, i) => (
            <li key={`${file.name}-${i}`} className="flex items-center gap-3 rounded-xl border border-line bg-deep/60 px-3 py-2.5">
              <FileText className="h-4 w-4 shrink-0 text-glow" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate text-sm">{file.name}</span>
              <span className="text-xs text-mist">{formatBytes(file.size)}</span>
              <button type="button" onClick={() => onChange(files.filter((_, j) => j !== i))} className="rounded-md p-1 text-mist hover:bg-white/5 hover:text-frost" aria-label={`Remove ${file.name}`}>
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

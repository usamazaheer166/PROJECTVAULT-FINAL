"use client";

import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { modalBackdrop, modalPanel } from "@/lib/animations";
import { cn } from "@/lib/utils";
import { useMounted } from "@/lib/hooks";

/** Accessible modal: portal, focus on open, Escape to close, scroll lock, focus return. */
export function Modal({ open, onClose, title, description, children, footer, size = "md" }) {
  const titleId = useId();
  const panelRef = useRef(null);
  const mounted = useMounted();
  // Keep the latest onClose without making the effect depend on it: pages pass a new function every render, and re-running
  // the effect on each keystroke returned focus to the trigger button and then stole it back to the panel (lost typing).
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });

  useEffect(() => {
    if (!open) return undefined;
    const previous = document.activeElement;
    const onKey = (e) => {
      if (e.key === "Escape") onCloseRef.current?.();
      if (e.key === "Tab" && panelRef.current) {
        const focusables = panelRef.current.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Move focus into the dialog on open, but never steal it from a field the user already focused inside it.
    const t = window.setTimeout(() => { if (panelRef.current && !panelRef.current.contains(document.activeElement)) panelRef.current.focus(); }, 30);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, [open]);

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[80] flex items-end justify-center p-3 sm:items-center sm:p-6" initial="hidden" animate="visible" exit="exit">
          <motion.div variants={modalBackdrop} className="absolute inset-0 bg-[#120E0B]/75 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
          <motion.div
            ref={panelRef}
            variants={modalPanel}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            className={cn(
              "surface-strong relative max-h-[90vh] w-full overflow-y-auto rounded-2xl p-6 shadow-glow focus:outline-none scrollbar-thin",
              size === "lg" ? "max-w-2xl" : size === "sm" ? "max-w-sm" : "max-w-lg"
            )}
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 id={titleId} className="text-lg font-semibold">{title}</h2>
                {description && <p className="mt-1 text-sm text-mist">{description}</p>}
              </div>
              <button type="button" onClick={onClose} className="-mr-2 -mt-1 rounded-lg p-2 text-mist hover:bg-white/5 hover:text-frost" aria-label="Close dialog">
                <X className="h-4 w-4" />
              </button>
            </div>
            {children}
            {footer && <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

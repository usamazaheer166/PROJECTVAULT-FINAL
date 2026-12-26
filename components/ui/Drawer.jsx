"use client";

import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { modalBackdrop } from "@/lib/animations";
import { cn } from "@/lib/utils";
import { useMounted } from "@/lib/hooks";

/** Accessible slide-over drawer with focus management, Escape-to-close, and smooth Framer Motion transition. */
export function Drawer({ open, onClose, title, description, side = "right", size = "md", children, footer }) {
  const titleId = useId();
  const panelRef = useRef(null);
  const mounted = useMounted();
  const reduce = useReducedMotion();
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
    const t = window.setTimeout(() => { if (panelRef.current && !panelRef.current.contains(document.activeElement)) panelRef.current.focus(); }, 30);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, [open]);

  if (!mounted) return null;
  const fromX = side === "left" ? "-100%" : "100%";

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[80]">
          <motion.div variants={modalBackdrop} initial="hidden" animate="visible" exit="exit" className="absolute inset-0 bg-[#120E0B]/75 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
          <motion.aside
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            initial={reduce ? { opacity: 0 } : { x: fromX }}
            animate={reduce ? { opacity: 1 } : { x: 0 }}
            exit={reduce ? { opacity: 0 } : { x: fromX }}
            transition={{ type: "spring", stiffness: 360, damping: 36 }}
            className={cn(
              "surface-strong fixed inset-y-0 flex w-full flex-col shadow-glow focus:outline-none",
              side === "left" ? "left-0 border-r border-line-strong" : "right-0 border-l border-line-strong",
              size === "lg" ? "max-w-xl" : size === "sm" ? "max-w-sm" : "max-w-md"
            )}
          >
            <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-5">
              <div className="min-w-0">
                <h2 id={titleId} className="font-display text-lg font-semibold">{title}</h2>
                {description && <p className="mt-1 text-sm text-mist">{description}</p>}
              </div>
              <button type="button" onClick={onClose} className="-mr-2 -mt-1 rounded-lg p-2 text-mist hover:bg-electric/10 hover:text-frost cursor-pointer" aria-label="Close panel">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-5 scrollbar-thin">{children}</div>
            {footer && <div className="flex flex-col-reverse gap-2 border-t border-line px-6 py-4 sm:flex-row sm:justify-end">{footer}</div>}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}

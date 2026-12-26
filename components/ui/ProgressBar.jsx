"use client";

import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

/** Animated gradient progress bar with an accessible progressbar role. */
export function ProgressBar({ value = 0, label, showValue = true, size = "md", className }) {
  const reduce = useReducedMotion();
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className={cn("w-full", className)}>
      {(label || showValue) && (
        <div className="mb-1.5 flex items-center justify-between text-xs">
          {label && <span className="text-mist">{label}</span>}
          {showValue && <span className="ml-auto font-semibold tabular-nums text-frost">{pct}%</span>}
        </div>
      )}
      <div
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label || "Progress"}
        className={cn("overflow-hidden rounded-full bg-frost/[0.08]", size === "sm" ? "h-1.5" : "h-2")}
      >
        <motion.div
          className="h-full rounded-full bg-gradient-to-r from-electric via-glow to-aqua shadow-[0_0_12px_rgb(214_166_107/0.55)]"
          initial={reduce ? false : { width: 0 }}
          whileInView={{ width: `${pct}%` }}
          viewport={{ once: true }}
          style={reduce ? { width: `${pct}%` } : undefined}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
    </div>
  );
}

"use client";

import { motion, useReducedMotion } from "framer-motion";
import { EASE_STANDARD } from "@/lib/animations";

/** Used by segment-level template.js files so only page content animates without remounting children. */
export function PageTransition({ children, className }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduce ? { duration: 0 } : { duration: 0.35, ease: EASE_STANDARD }}
    >
      {children}
    </motion.div>
  );
}

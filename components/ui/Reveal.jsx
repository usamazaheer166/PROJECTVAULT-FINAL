"use client";

import { motion, useReducedMotion } from "framer-motion";
import { EASE_STANDARD, VIEWPORT_ONCE, staggerContainer, staggerItem } from "@/lib/animations";

/** Scroll-triggered entrance that respects prefers-reduced-motion. */
export function Reveal({ children, delay = 0, y = 20, className, as = "div" }) {
  const reduce = useReducedMotion();
  const Comp = motion[as] || motion.div;
  if (reduce) {
    const Tag = as;
    return <Tag className={className}>{children}</Tag>;
  }
  return (
    <Comp
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={VIEWPORT_ONCE}
      transition={{ duration: 0.55, delay, ease: EASE_STANDARD }}
      className={className}
    >
      {children}
    </Comp>
  );
}

/** Staggered group: wrap children in <StaggerItem>. */
export function Stagger({ children, className }) {
  return (
    <motion.div className={className} variants={staggerContainer} initial="hidden" whileInView="visible" viewport={VIEWPORT_ONCE}>
      {children}
    </motion.div>
  );
}

export function StaggerItem({ children, className }) {
  const reduce = useReducedMotion();
  return (
    <motion.div className={className} variants={reduce ? undefined : staggerItem}>
      {children}
    </motion.div>
  );
}

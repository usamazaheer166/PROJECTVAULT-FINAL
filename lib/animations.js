/**
 * Shared Framer Motion conventions. Motion stays on opacity/transform
 * (GPU-composited) and every consumer checks prefers-reduced-motion.
 */
export const EASE_STANDARD = [0.22, 1, 0.36, 1];
export const VIEWPORT_ONCE = { once: true, amount: 0.15 };

export const fadeUp = {
  hidden: { opacity: 0, y: 18 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE_STANDARD } },
};

export const staggerContainer = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.07, delayChildren: 0.05 } },
};

export const staggerItem = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.45, ease: EASE_STANDARD } },
};

export const modalBackdrop = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.2 } },
  exit: { opacity: 0, transition: { duration: 0.15 } },
};

export const modalPanel = {
  hidden: { opacity: 0, scale: 0.96, y: 12 },
  visible: { opacity: 1, scale: 1, y: 0, transition: { duration: 0.28, ease: EASE_STANDARD } },
  exit: { opacity: 0, scale: 0.97, y: 8, transition: { duration: 0.16, ease: EASE_STANDARD } },
};

export const dropdown = {
  hidden: { opacity: 0, y: -6, scale: 0.98 },
  visible: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.18, ease: EASE_STANDARD } },
  exit: { opacity: 0, y: -4, scale: 0.98, transition: { duration: 0.12 } },
};

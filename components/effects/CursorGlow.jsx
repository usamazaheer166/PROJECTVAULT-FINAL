"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/**
 * Radial warm champagne spotlight that follows the pointer inside its parent section.
 * Position is eased in a requestAnimationFrame loop and written to CSS variables,
 * so React never re-renders. Only active on fine pointers without reduced motion.
 */
export function CursorGlow({ className, size = 520 }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    const host = el?.parentElement;
    if (!el || !host) return undefined;
    const fine = window.matchMedia("(pointer: fine)").matches;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!fine || reduce) return undefined;

    let frame = 0;
    let tx = 0;
    let ty = 0;
    let x = 0;
    let y = 0;
    let running = false;

    const tick = () => {
      x += (tx - x) * 0.14;
      y += (ty - y) * 0.14;
      el.style.setProperty("--gx", `${x}px`);
      el.style.setProperty("--gy", `${y}px`);
      if (Math.abs(tx - x) > 0.5 || Math.abs(ty - y) > 0.5) {
        frame = requestAnimationFrame(tick);
      } else {
        running = false;
      }
    };

    const onMove = (event) => {
      const rect = host.getBoundingClientRect();
      tx = event.clientX - rect.left;
      ty = event.clientY - rect.top;
      el.style.opacity = "1";
      if (!running) {
        running = true;
        frame = requestAnimationFrame(tick);
      }
    };
    const onLeave = () => {
      el.style.opacity = "0";
    };

    host.addEventListener("pointermove", onMove, { passive: true });
    host.addEventListener("pointerleave", onLeave);
    return () => {
      cancelAnimationFrame(frame);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 z-0 opacity-0 transition-opacity duration-500", className)}
      style={{
        background: `radial-gradient(${size}px circle at var(--gx, 50%) var(--gy, 50%), rgb(214 166 107 / 0.16), rgb(181 139 97 / 0.08) 38%, transparent 68%)`,
      }}
    />
  );
}

"use client";

import { useRef } from "react";
import { cn } from "@/lib/utils";

/**
 * Card with subtle 3D tilt, pointer-tracked border glow and light reflection.
 * Writes CSS variables directly (no state) and only tilts on fine pointers.
 */
export function TiltCard({ as: Tag = "div", className, children, max = 6, ...props }) {
  const ref = useRef(null);
  const frame = useRef(0);

  const onPointerMove = (event) => {
    const el = ref.current;
    if (!el || event.pointerType !== "mouse") return;
    const rect = el.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width;
    const py = (event.clientY - rect.top) / rect.height;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      el.style.setProperty("--mx", `${px * 100}%`);
      el.style.setProperty("--my", `${py * 100}%`);
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        el.style.transform = `perspective(900px) rotateX(${(0.5 - py) * max}deg) rotateY(${(px - 0.5) * max}deg) translateY(-3px)`;
      }
    });
  };

  const onPointerLeave = () => {
    cancelAnimationFrame(frame.current);
    if (ref.current) ref.current.style.transform = "";
  };

  return (
    <Tag
      ref={ref}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      className={cn(
        "spotlight surface min-w-0 rounded-2xl transition-[transform,box-shadow] duration-300 ease-out will-change-transform hover:shadow-glow",
        className
      )}
      {...props}
    >
      {children}
    </Tag>
  );
}

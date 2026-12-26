"use client";

import { useEffect } from "react";

/**
 * Site-wide water ripple on click. Uses one delegated pointerdown listener and
 * short-lived DOM nodes (no React state, so no re-renders). Elements are
 * pointer-events: none, so clicks are never blocked. Disabled for reduced motion.
 */
export function ClickRipple() {
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    let active = 0;

    const spawn = (className, x, y) => {
      const el = document.createElement("span");
      el.className = className;
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
      el.setAttribute("aria-hidden", "true");
      const remove = () => {
        el.remove();
        active -= 1;
      };
      el.addEventListener("animationend", remove, { once: true });
      // Safety net if the animation is interrupted.
      window.setTimeout(() => el.isConnected && remove(), 1200);
      active += 1;
      document.body.appendChild(el);
    };

    const onPointerDown = (event) => {
      if (media.matches || event.button !== 0 || active > 12) return;
      const { clientX: x, clientY: y } = event;
      spawn("vault-ripple", x, y);
      spawn("vault-ripple-ring", x, y);
      spawn("vault-ripple-ring delay", x, y);
    };

    document.addEventListener("pointerdown", onPointerDown, { passive: true });
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, []);

  return null;
}

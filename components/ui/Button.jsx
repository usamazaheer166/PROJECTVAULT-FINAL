"use client";

import { forwardRef, useRef } from "react";
import Link from "next/link";
import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";

const VARIANTS = {
  primary:
    "text-[var(--pv-btn-text)] [background:var(--pv-btn-grad)] shadow-[0_8px_26px_-8px_rgb(181_139_97/0.72)] hover:shadow-[0_10px_32px_-6px_rgb(214_166_107/0.55)] hover:brightness-105 border border-glow/25",
  secondary: "surface text-frost hover:border-line-strong hover:bg-raised/70",
  ghost: "text-mist hover:text-frost hover:bg-electric/12 border border-transparent",
  danger: "text-white bg-danger/90 hover:bg-danger border border-white/10 shadow-[0_8px_24px_-10px_rgb(224_108_101/0.65)]",
  outline: "border border-line-strong text-frost hover:bg-electric/12 hover:border-glow/65",
};

const SIZES = {
  sm: "h-9 px-3.5 text-sm gap-1.5 rounded-lg",
  md: "h-11 px-5 text-sm gap-2 rounded-xl",
  lg: "h-12 px-6 text-[15px] gap-2.5 rounded-xl",
  icon: "h-10 w-10 rounded-xl",
};

/**
 * Button / link with glow, active press, focus ring and optional magnetic pull.
 * The site-wide ClickRipple supplies click ripples, so none is duplicated here.
 */
export const Button = forwardRef(function Button(
  { href, variant = "primary", size = "md", magnetic = false, loading = false, className, children, type = "button", disabled, ...props },
  forwardedRef
) {
  const innerRef = useRef(null);

  const setRefs = (node) => {
    innerRef.current = node;
    if (typeof forwardedRef === "function") forwardedRef(node);
    else if (forwardedRef) forwardedRef.current = node;
  };

  const onPointerMove = (event) => {
    if (!magnetic || event.pointerType !== "mouse") return;
    const el = innerRef.current;
    const rect = el.getBoundingClientRect();
    const dx = (event.clientX - rect.left - rect.width / 2) * 0.18;
    const dy = (event.clientY - rect.top - rect.height / 2) * 0.25;
    el.style.transform = `translate(${dx}px, ${dy}px)`;
  };
  const onPointerLeave = () => {
    if (magnetic && innerRef.current) innerRef.current.style.transform = "";
  };

  const classes = cn(
    "relative inline-flex select-none items-center justify-center whitespace-nowrap font-semibold transition-[transform,box-shadow,background-color,border-color,filter,color] duration-200 ease-out active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aqua cursor-pointer",
    VARIANTS[variant],
    SIZES[size],
    className
  );

  const content = (
    <>
      {loading && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </>
  );

  if (href) {
    return (
      <Link ref={setRefs} href={href} className={classes} onPointerMove={onPointerMove} onPointerLeave={onPointerLeave} {...props}>
        {content}
      </Link>
    );
  }

  return (
    <button
      ref={setRefs}
      type={type}
      className={classes}
      disabled={disabled || loading}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      {...props}
    >
      {content}
    </button>
  );
});

"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { dropdown } from "@/lib/animations";
import { cn } from "@/lib/utils";

export function SearchBar({ value, onChange, placeholder = "Search…", className, label = "Search" }) {
  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-mist" aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className="h-11 w-full rounded-xl border border-line bg-deep/75 pl-10 pr-9 text-sm text-frost placeholder:text-mist/60 focus:border-glow/75 focus:outline-none focus:shadow-[0_0_0_4px_rgb(214_166_107/0.20)] [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button type="button" onClick={() => onChange("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-mist hover:text-frost" aria-label="Clear search">
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

/** Single-select dropdown with keyboard support and click-outside close. */
export function FilterDropdown({ label, value, onChange, options, className }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const listId = useId();
  const current = options.find((o) => o.value === value) || options[0];

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (!ref.current?.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className={cn("relative", className)}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        className="flex h-11 w-full items-center justify-between gap-2 rounded-xl border border-line bg-deep/70 px-3.5 text-sm hover:border-line-strong"
      >
        <span className="truncate">
          <span className="text-mist">{label}: </span>
          <span className="font-medium">{current?.label}</span>
        </span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-mist transition-transform", open && "rotate-180")} aria-hidden="true" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul
            id={listId}
            role="listbox"
            aria-label={label}
            variants={dropdown}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="surface-strong absolute left-0 right-0 z-30 mt-2 min-w-44 overflow-hidden rounded-xl p-1 shadow-glow"
          >
            {options.map((opt) => (
              <li key={opt.value}>
                <button
                  type="button"
                  role="option"
                  aria-selected={opt.value === value}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={cn("flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-electric/15", opt.value === value ? "text-frost" : "text-mist")}
                >
                  {opt.label}
                  {opt.value === value && <Check className="h-4 w-4 text-aqua" aria-hidden="true" />}
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Segmented tabs with an animated active indicator. */
export function Tabs({ tabs, value, onChange, className, layoutId = "tabs" }) {
  return (
    <div role="tablist" className={cn("inline-flex max-w-full overflow-x-auto rounded-xl border border-line bg-deep/60 p-1 scrollbar-thin", className)}>
      {tabs.map((tab) => {
        const active = tab.value === value;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.value)}
            className={cn("relative flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-medium transition-colors", active ? "text-[var(--pv-btn-text)]" : "text-mist hover:text-frost")}
          >
            {active && (
              <motion.span layoutId={layoutId} className="absolute inset-0 rounded-lg [background:var(--pv-btn-grad)] shadow-[0_6px_18px_-6px_rgb(181_139_97/0.75)]" transition={{ type: "spring", stiffness: 420, damping: 34 }} />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {tab.icon}
              {tab.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

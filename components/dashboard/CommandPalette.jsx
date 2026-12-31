"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, FolderKanban, Milestone, Moon, Search, Sun, Users, X } from "lucide-react";
import { Icon } from "@/components/ui/Icon";
import { useTheme } from "@/components/ui/ThemeProvider";
import { useWorkspaceState } from "@/components/workspace/WorkspaceProvider";
import { DASHBOARD_NAV } from "@/lib/navigation";
import { cn } from "@/lib/utils";

/**
 * Global Command Palette (Ctrl+K / Cmd+K) searching real workspace projects,
 * milestones, people (admin), navigation pages, and quick theme switching.
 */
export function CommandPalette({ role, open, onClose }) {
  const router = useRouter();
  const ws = useWorkspaceState();
  const { theme, toggleTheme } = useTheme();
  const inputRef = useRef(null);
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    if (!open) return undefined;
    const t = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(t);
  }, [open]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out = [];
    const navItems = DASHBOARD_NAV[role] || [];

    for (const nav of navItems) {
      if (!q || nav.label.toLowerCase().includes(q)) {
        out.push({
          id: `nav-${nav.href}`,
          group: "Navigation",
          title: nav.label,
          subtitle: nav.href,
          iconName: nav.icon,
          run: () => router.push(nav.href),
        });
      }
    }

    const projects = ws?.dataset?.getProjects?.() || [];
    for (const p of projects) {
      const hay = `${p.title || ""} ${p.code || ""} ${p.status || ""}`.toLowerCase();
      if (!q || hay.includes(q)) {
        out.push({
          id: `proj-${p.id}`,
          group: "Projects",
          title: p.title || "Untitled project",
          subtitle: [p.code, p.status].filter(Boolean).join(" · "),
          kind: "project",
          run: () => router.push(`/${role}/projects/${p.id}`),
        });
      }
    }

    const milestones = ws?.dataset?.getMilestonesAll?.() || [];
    for (const m of milestones.slice(0, 25)) {
      const hay = `${m.title || ""} ${m.status || ""}`.toLowerCase();
      if (q && hay.includes(q)) {
        out.push({
          id: `ms-${m.id}`,
          group: "Milestones",
          title: m.title,
          subtitle: m.status,
          kind: "milestone",
          run: () => router.push(`/${role}/milestones`),
        });
      }
    }

    if (role === "admin") {
      const users = ws?.dataset?.getUsers?.() || [];
      for (const u of users) {
        const hay = `${u.name || ""} ${u.email || ""} ${u.role || ""}`.toLowerCase();
        if (q && hay.includes(q)) {
          out.push({
            id: `usr-${u.id}`,
            group: "Users",
            title: u.name || u.email,
            subtitle: `${u.email} · ${u.role}`,
            kind: "user",
            run: () => router.push("/admin/users"),
          });
        }
      }
    }

    const themeLabel = theme === "light" ? "Switch to Deep Ocean Dark theme" : "Switch to Deep Ocean Light theme";
    if (!q || "theme dark light mode appearance".includes(q) || themeLabel.toLowerCase().includes(q)) {
      out.push({
        id: "action-theme",
        group: "Preferences",
        title: themeLabel,
        subtitle: "Instant theme switch without page reload",
        kind: "theme",
        run: () => toggleTheme(),
      });
    }

    return out.slice(0, 14);
  }, [query, role, ws, router, theme, toggleTheme]);

  const safeIdx = items.length ? Math.min(activeIdx, items.length - 1) : 0;

  const execute = (item) => {
    if (!item) return;
    onClose();
    setQuery("");
    setActiveIdx(0);
    item.run();
  };

  const onKeyDown = (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => (items.length ? (i + 1) % items.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      execute(items[safeIdx]);
    }
  };

  const handleClose = () => {
    setQuery("");
    setActiveIdx(0);
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[75] flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Quick search command palette">
          <motion.div
            className="absolute inset-0 bg-[#04141A]/75 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
            aria-hidden="true"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            onKeyDown={onKeyDown}
            className="surface-strong relative z-10 w-full max-w-xl overflow-hidden rounded-2xl shadow-glow"
          >
            <div className="flex items-center gap-3 border-b border-line px-4 py-3.5">
              <Search className="h-4 w-4 shrink-0 text-glow" aria-hidden="true" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => { setQuery(e.target.value); setActiveIdx(0); }}
                placeholder="Jump to a page, project, milestone, or switch theme..."
                aria-label="Search workspace"
                className="w-full bg-transparent text-sm text-frost placeholder:text-mist/65 focus:outline-none"
              />
              <button type="button" onClick={handleClose} aria-label="Close quick search" className="rounded-lg p-1 text-mist hover:bg-electric/15 hover:text-frost cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto p-2 scrollbar-thin">
              {items.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-mist">No matching workspace items for &ldquo;{query}&rdquo;.</p>
              ) : (
                <ul role="listbox" aria-label="Search results" className="space-y-0.5">
                  {items.map((item, idx) => {
                    const selected = idx === safeIdx;
                    return (
                      <li key={item.id} role="option" aria-selected={selected}>
                        <button
                          type="button"
                          onMouseEnter={() => setActiveIdx(idx)}
                          onClick={() => execute(item)}
                          className={cn(
                            "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors cursor-pointer",
                            selected ? "bg-electric/20 text-frost ring-1 ring-glow/35" : "text-mist hover:bg-electric/10 hover:text-frost"
                          )}
                        >
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-deep/90 text-glow">
                            {item.iconName ? <Icon name={item.iconName} className="h-4 w-4" /> : item.kind === "project" ? <FolderKanban className="h-4 w-4" /> : item.kind === "milestone" ? <Milestone className="h-4 w-4" /> : item.kind === "user" ? <Users className="h-4 w-4" /> : theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-frost">{item.title}</span>
                            <span className="block truncate text-xs text-mist">{item.group} · {item.subtitle}</span>
                          </span>
                          <ArrowRight className={cn("h-3.5 w-3.5 shrink-0 transition-opacity", selected ? "text-aqua opacity-100" : "opacity-0")} aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            <div className="flex items-center justify-between border-t border-line bg-deep/60 px-4 py-2 text-[11px] text-mist">
              <span>Use ↑↓ to navigate · Enter to open · Esc to close</span>
              <span className="font-semibold text-glow">Ctrl + K</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

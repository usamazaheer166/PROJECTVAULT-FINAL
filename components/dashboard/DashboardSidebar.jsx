"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { LogOut, X } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { Icon } from "@/components/ui/Icon";
import { Avatar } from "@/components/ui/Avatar";
import { DASHBOARD_NAV, ROLE_LABELS } from "@/lib/navigation";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { cn } from "@/lib/utils";

function isActive(pathname, href, items) {
  if (pathname === href) return true;
  const best = items.filter((i) => pathname.startsWith(`${i.href}/`)).sort((a, b) => b.href.length - a.href.length)[0];
  return best?.href === href && !items.some((i) => i.href === pathname);
}

function SidebarContent({ role, user, onNavigate }) {
  const pathname = usePathname();
  const items = DASHBOARD_NAV[role];

  return (
    <div className="flex h-full flex-col text-[#F4F6FB]">
      <div className="flex h-16 items-center px-5">
        <Logo href={`/${role}/dashboard`} className="text-[#F4F6FB]" />
      </div>
      <div className="mx-5 h-px bg-gradient-to-r from-transparent via-[#A78BFA]/30 to-transparent" />
      <p className="px-6 pb-2 pt-5 text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]/80">{ROLE_LABELS[role]} workspace</p>
      <nav aria-label={`${ROLE_LABELS[role]} navigation`} className="flex-1 overflow-y-auto px-3 scrollbar-thin">
        <ul className="space-y-1">
          {items.map((item) => {
            const active = isActive(pathname, item.href, items);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                    active ? "text-white" : "text-[#94A3B8] hover:bg-white/[0.05] hover:text-[#F4F6FB]"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId={`sidebar-active-${role}`}
                      className="absolute inset-0 rounded-xl border border-[#A78BFA]/35 bg-gradient-to-r from-[#7C3AED]/35 to-[#7C3AED]/5 shadow-[0_0_24px_-8px_rgb(124_58_237/0.9)]"
                      transition={{ type: "spring", stiffness: 380, damping: 32 }}
                    />
                  )}
                  <span
                    className={cn(
                      "relative z-10 flex h-8 w-8 items-center justify-center rounded-lg transition-colors",
                      active ? "bg-[#7C3AED] text-white shadow-[0_0_16px_rgb(124_58_237/0.75)]" : "bg-white/[0.05] text-[#A78BFA] group-hover:bg-[#7C3AED]/25"
                    )}
                  >
                    <Icon name={item.icon} className="h-4 w-4" />
                  </span>
                  <span className="relative z-10 truncate">{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="m-3 rounded-2xl border border-[#A78BFA]/20 bg-[#152038]/80 p-3">
        <div className="flex items-center gap-3">
          <Avatar name={user?.name} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-[#F4F6FB]">{user?.name}</p>
            <p className="truncate text-xs text-[#94A3B8]">{user?.department || ROLE_LABELS[role]}</p>
          </div>
          <SignOutButton className="rounded-lg p-2 text-[#94A3B8] hover:bg-white/5 hover:text-[#F4F6FB]" aria-label="Sign out">
            <LogOut className="h-4 w-4" />
          </SignOutButton>
        </div>
      </div>
    </div>
  );
}

export function DashboardSidebar({ role, user, open, onClose }) {
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <>
      <aside className="sidebar-dark sticky top-0 hidden h-screen w-[264px] shrink-0 border-r lg:block">
        <SidebarContent role={role} user={user} />
      </aside>
      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-[60] lg:hidden">
            <motion.div className="absolute inset-0 bg-[#050814]/75 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} aria-hidden="true" />
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label="Navigation menu"
              className="sidebar-dark absolute inset-y-0 left-0 w-[min(288px,86vw)] border-r shadow-glow"
              initial={reduce ? { opacity: 0 } : { x: "-100%" }}
              animate={reduce ? { opacity: 1 } : { x: 0 }}
              exit={reduce ? { opacity: 0 } : { x: "-100%" }}
              transition={{ type: "spring", stiffness: 340, damping: 36 }}
            >
              <button type="button" onClick={onClose} className="absolute right-3 top-3.5 z-10 rounded-lg p-2 text-[#94A3B8] hover:bg-white/5 hover:text-[#F4F6FB]" aria-label="Close menu">
                <X className="h-5 w-5" />
              </button>
              <SidebarContent role={role} user={user} onNavigate={onClose} />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}

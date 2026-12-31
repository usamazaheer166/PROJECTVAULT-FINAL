"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, Check, CheckCheck, ChevronDown, ChevronRight, LogOut, Menu, Search, User } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Drawer } from "@/components/ui/Drawer";
import { ThemeToggle } from "@/components/ui/ThemeProvider";
import { Tabs } from "@/components/ui/Controls";
import { Button } from "@/components/ui/Button";
import { DASHBOARD_NAV, ROLE_LABELS } from "@/lib/navigation";
import { api } from "@/lib/api-client/client";
import { useWorkspaceState } from "@/components/workspace/WorkspaceProvider";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { ProfileDialog } from "@/components/auth/ProfileDialog";
import { CommandPalette } from "@/components/dashboard/CommandPalette";
import { dropdown } from "@/lib/animations";
import { cn, formatDate, titleCase } from "@/lib/utils";

function usePopover() {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return [open, setOpen, ref];
}

function buildCrumbs(pathname, role) {
  const items = DASHBOARD_NAV[role];
  const exact = items.find((i) => i.href === pathname);
  if (exact) return [ROLE_LABELS[role], exact.label];
  const parent = items.filter((i) => pathname.startsWith(`${i.href}/`)).sort((a, b) => b.href.length - a.href.length)[0];
  if (parent) return [ROLE_LABELS[role], parent.label, "Details"];
  return [ROLE_LABELS[role], titleCase(pathname.split("/").pop() || "")];
}

export function DashboardNavbar({ role, user, onOpenMenu }) {
  const pathname = usePathname();
  const [profileDialog, setProfileDialog] = useState(false);
  const [notifDrawer, setNotifDrawer] = useState(false);
  const [notifTab, setNotifTab] = useState("all");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const ws = useWorkspaceState();
  const notifications = ws?.dataset?.getNotifications() || [];
  const unread = notifications.filter((n) => !n.read).length;
  const crumbs = buildCrumbs(pathname, role);
  const [notifOpen, setNotifOpen, notifRef] = usePopover();
  const [profileOpen, setProfileOpen, profileRef] = usePopover();

  useEffect(() => {
    const onShortcut = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    document.addEventListener("keydown", onShortcut);
    return () => document.removeEventListener("keydown", onShortcut);
  }, []);

  const markOneRead = (n) => {
    if (n.read) return;
    ws?.act(() => api.patch(`/notifications/${n.id}/read`), { success: "Notification marked as read" });
  };

  const markAllRead = () => {
    if (unread === 0) return;
    ws?.act(() => api.post("/notifications/read-all"), { success: "All notifications marked as read" });
  };

  const drawerList = notifTab === "unread" ? notifications.filter((n) => !n.read) : notifications;

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-board/85 backdrop-blur-xl">
      <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
        <button type="button" onClick={onOpenMenu} className="rounded-xl p-2 text-mist hover:bg-electric/10 hover:text-frost lg:hidden cursor-pointer" aria-label="Open navigation menu">
          <Menu className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <nav aria-label="Breadcrumb">
            <ol className="flex items-center gap-1 text-xs text-mist">
              {crumbs.slice(0, -1).map((c) => (
                <li key={c} className="flex items-center gap-1">
                  {c}
                  <ChevronRight className="h-3 w-3" aria-hidden="true" />
                </li>
              ))}
            </ol>
          </nav>
          <p className="truncate font-display text-[15px] font-semibold">{crumbs[crumbs.length - 1]}</p>
        </div>

        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          aria-label="Open quick search (Ctrl+K)"
          className="hidden h-10 w-56 items-center gap-2 rounded-xl border border-line bg-deep/75 px-3 text-sm text-mist transition-colors hover:border-line-strong hover:text-frost md:inline-flex xl:w-64 cursor-pointer"
        >
          <Search className="h-4 w-4 shrink-0 text-glow" aria-hidden="true" />
          <span className="flex-1 truncate text-left">{role === "admin" ? "Quick search..." : "Search workspace..."}</span>
          <kbd className="rounded-md border border-line bg-panel/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-mist">Ctrl K</kbd>
        </button>

        <ThemeToggle />

        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((o) => !o)}
            aria-expanded={notifOpen}
            aria-haspopup="true"
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-deep/60 text-mist hover:border-line-strong hover:text-frost cursor-pointer"
            aria-label={`Notifications, ${unread} unread`}
          >
            <Bell className="h-4 w-4" />
            {unread > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-electric px-1 text-[10px] font-bold text-[var(--pv-btn-text)] shadow-[0_0_10px_rgb(34_211_197/0.75)]">
                {unread > 99 ? "99+" : unread}
              </span>
            )}
          </button>
          <AnimatePresence>
            {notifOpen && (
              <motion.div variants={dropdown} initial="hidden" animate="visible" exit="exit" className="surface-strong absolute right-0 mt-2 w-[min(360px,calc(100vw-2rem))] rounded-2xl p-2 shadow-glow">
                <div className="flex items-center justify-between px-3 py-2">
                  <p className="text-sm font-semibold">Notifications {unread > 0 && <span className="ml-1 text-xs font-medium text-aqua">({unread} unread)</span>}</p>
                  <button
                    type="button"
                    onClick={() => { setNotifOpen(false); setNotifDrawer(true); }}
                    className="text-xs font-medium text-glow hover:text-aqua cursor-pointer"
                  >
                    View all
                  </button>
                </div>
                <ul className="max-h-80 overflow-y-auto scrollbar-thin">
                  {notifications.length === 0 && <li className="px-3 py-4 text-sm text-mist">You&apos;re all caught up. No notifications yet.</li>}
                  {notifications.slice(0, 6).map((n) => (
                    <li key={n.id} className="rounded-xl px-3 py-2.5 hover:bg-electric/[0.07]">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-2 text-sm font-medium">
                            {!n.read && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-aqua" aria-label="Unread" />}
                            <span className="truncate">{n.title}</span>
                          </p>
                          <p className="mt-0.5 text-xs text-mist">{n.body}</p>
                          <p className="mt-1 text-[11px] text-mist/75">{formatDate(n.createdAt)}</p>
                        </div>
                        {!n.read && (
                          <button
                            type="button"
                            onClick={() => markOneRead(n)}
                            title="Mark as read"
                            aria-label={`Mark "${n.title}" as read`}
                            className="shrink-0 rounded-lg p-1.5 text-mist hover:bg-electric/15 hover:text-aqua cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  disabled={unread === 0}
                  onClick={() => { markAllRead(); setNotifOpen(false); }}
                  className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium text-glow hover:bg-electric/[0.08] disabled:opacity-50 cursor-pointer"
                >
                  <CheckCheck className="h-4 w-4" aria-hidden="true" />
                  Mark all as read
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div ref={profileRef} className="relative">
          <button type="button" onClick={() => setProfileOpen((o) => !o)} aria-expanded={profileOpen} aria-haspopup="true" className="flex items-center gap-2 rounded-xl border border-transparent p-1 pr-2 hover:border-line cursor-pointer" aria-label="Account menu">
            <Avatar name={user?.name} size="sm" />
            <span className="hidden text-left sm:block">
              <span className="block max-w-36 truncate text-sm font-semibold leading-tight">{user?.name}</span>
              <span className="block text-[11px] text-mist">{ROLE_LABELS[role]}</span>
            </span>
            <ChevronDown className={cn("hidden h-4 w-4 text-mist transition-transform sm:block", profileOpen && "rotate-180")} aria-hidden="true" />
          </button>
          <AnimatePresence>
            {profileOpen && (
              <motion.div variants={dropdown} initial="hidden" animate="visible" exit="exit" className="surface-strong absolute right-0 mt-2 w-60 rounded-2xl p-2 shadow-glow">
                <div className="border-b border-line px-3 pb-3 pt-2">
                  <p className="text-sm font-semibold">{user?.name}</p>
                  <p className="truncate text-xs text-mist">{user?.email}</p>
                </div>
                <ul className="py-1 text-sm">
                  <li><button type="button" onClick={() => { setProfileDialog(true); setProfileOpen(false); }} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-mist hover:bg-electric/[0.08] hover:text-frost cursor-pointer"><User className="h-4 w-4" />Profile</button></li>
                  <li className="mt-1 border-t border-line pt-1"><SignOutButton className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-mist hover:bg-electric/[0.08] hover:text-frost"><LogOut className="h-4 w-4" />Sign out</SignOutButton></li>
                </ul>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <ProfileDialog key={user?.id} open={profileDialog} onClose={() => setProfileDialog(false)} user={user} />
      <CommandPalette role={role} open={paletteOpen} onClose={() => setPaletteOpen(false)} />

      <Drawer
        open={notifDrawer}
        onClose={() => setNotifDrawer(false)}
        title="Notifications"
        description={unread > 0 ? `${unread} unread notification${unread === 1 ? "" : "s"}` : "All caught up"}
        footer={
          <Button variant="secondary" disabled={unread === 0} onClick={markAllRead}>
            <CheckCheck className="h-4 w-4" aria-hidden="true" /> Mark all as read
          </Button>
        }
      >
        <div className="mb-4">
          <Tabs
            layoutId="notif-drawer-tabs"
            value={notifTab}
            onChange={setNotifTab}
            tabs={[
              { value: "all", label: `All (${notifications.length})` },
              { value: "unread", label: `Unread (${unread})` },
            ]}
          />
        </div>
        {drawerList.length === 0 ? (
          <p className="py-10 text-center text-sm text-mist">No notifications in this view.</p>
        ) : (
          <ul className="space-y-2.5">
            {drawerList.map((n) => (
              <li key={n.id} className={cn("rounded-xl border p-3.5", n.read ? "border-line bg-deep/40" : "border-glow/35 bg-electric/[0.07]")}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 text-sm font-semibold">
                      {!n.read && <span className="h-2 w-2 shrink-0 rounded-full bg-aqua" />}
                      {n.title}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-mist">{n.body}</p>
                    <p className="mt-2 text-[11px] text-mist/75">{formatDate(n.createdAt)}</p>
                  </div>
                  {!n.read && (
                    <Button size="sm" variant="ghost" onClick={() => markOneRead(n)}>
                      Mark read
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Drawer>
    </header>
  );
}

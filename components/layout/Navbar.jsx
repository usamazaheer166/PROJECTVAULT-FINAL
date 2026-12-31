"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Menu, X } from "lucide-react";
import { Logo } from "@/components/ui/Logo";
import { Button } from "@/components/ui/Button";
import { ThemeToggle } from "@/components/ui/ThemeProvider";
import { PUBLIC_NAV } from "@/lib/navigation";
import { cn } from "@/lib/utils";

/** Public site navigation: route links with an animated active pill, theme toggle, and a mobile sheet. */
export function Navbar() {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [openPath, setOpenPath] = useState(null);
  const open = openPath === pathname;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && setOpenPath(null);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className={cn("sticky top-0 z-50 transition-[background-color,border-color,backdrop-filter] duration-300", scrolled || open ? "border-b border-line bg-night/85 backdrop-blur-xl" : "border-b border-transparent")}>
      <nav aria-label="Main" className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Logo />
        <ul className="hidden items-center gap-1 rounded-2xl border border-line bg-deep/60 p-1 backdrop-blur lg:flex">
          {PUBLIC_NAV.map((item) => {
            const active = pathname === item.href;
            return (
              <li key={item.href}>
                <Link href={item.href} aria-current={active ? "page" : undefined} className={cn("relative block rounded-xl px-4 py-2 text-sm font-medium transition-colors", active ? "text-[var(--pv-btn-text)]" : "text-mist hover:text-frost")}>
                  {active && <motion.span layoutId="public-nav-pill" className="absolute inset-0 rounded-xl [background:var(--pv-btn-grad)] shadow-[0_6px_18px_-6px_rgb(14_116_144/0.75)]" transition={{ type: "spring", stiffness: 400, damping: 34 }} />}
                  <span className="relative">{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
        <div className="hidden items-center gap-2 lg:flex">
          <ThemeToggle />
          <Button href="/login" variant="ghost" size="sm">Sign in</Button>
          <Button href="/register" size="sm" magnetic>Get started</Button>
        </div>
        <div className="flex items-center gap-2 lg:hidden">
          <ThemeToggle />
          <button type="button" className="rounded-xl border border-line p-2.5 text-frost cursor-pointer" onClick={() => setOpenPath(open ? null : pathname)} aria-expanded={open} aria-controls="mobile-nav" aria-label={open ? "Close menu" : "Open menu"}>
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </nav>
      <AnimatePresence>
        {open && (
          <motion.div id="mobile-nav" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25 }} className="overflow-hidden border-t border-line bg-night/95 backdrop-blur-xl lg:hidden">
            <ul className="space-y-1 px-4 py-4">
              {PUBLIC_NAV.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} aria-current={pathname === item.href ? "page" : undefined} className={cn("block rounded-xl px-4 py-3 text-base font-medium", pathname === item.href ? "bg-electric/20 text-frost ring-1 ring-inset ring-glow/35" : "text-mist hover:bg-electric/10")}>
                    {item.label}
                  </Link>
                </li>
              ))}
              <li className="grid grid-cols-2 gap-2 pt-3">
                <Button href="/login" variant="secondary">Sign in</Button>
                <Button href="/register">Get started</Button>
              </li>
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

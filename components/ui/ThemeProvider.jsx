"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import { motion } from "framer-motion";
import { Moon, Sun } from "lucide-react";
import { Toaster } from "sonner";
import { cn } from "@/lib/utils";

const ThemeCtx = createContext({ theme: "dark", toggleTheme: () => {}, setTheme: () => {} });
const COOKIE_NAME = "pv_theme";

const listeners = new Set();
let currentTheme = null;

function readThemeCookie() {
  if (typeof document === "undefined") return "dark";
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${COOKIE_NAME}=(dark|light)(?:;|$)`));
  return match ? match[1] : "dark";
}

function getSnapshot() {
  if (currentTheme === null) currentTheme = readThemeCookie();
  return currentTheme;
}

function subscribe(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function applyTheme(next) {
  const val = next === "light" ? "light" : "dark";
  currentTheme = val;
  if (typeof document !== "undefined") {
    document.cookie = `${COOKIE_NAME}=${val}; path=/; max-age=31536000; SameSite=Lax`;
    document.documentElement.setAttribute("data-theme", val);
  }
  listeners.forEach((cb) => cb());
}

export function ThemeProvider({ children, initialTheme = "dark" }) {
  const serverSnap = useCallback(() => (initialTheme === "light" ? "light" : "dark"), [initialTheme]);
  const theme = useSyncExternalStore(subscribe, getSnapshot, serverSnap);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  const setTheme = useCallback((next) => applyTheme(next), []);
  const toggleTheme = useCallback(() => applyTheme(getSnapshot() === "dark" ? "light" : "dark"), []);

  const value = useMemo(() => ({ theme, setTheme, toggleTheme }), [theme, setTheme, toggleTheme]);

  return (
    <ThemeCtx.Provider value={value}>
      {children}
      <Toaster
        position="bottom-right"
        theme={theme}
        closeButton
        toastOptions={{
          style:
            theme === "light"
              ? { background: "#FFFFFF", border: "1px solid #D6E8E9", color: "#102A32" }
              : { background: "#103541", border: "1px solid #214B55", color: "#F0FAFA" },
        }}
      />
    </ThemeCtx.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeCtx);
}

/** Animated Deep Ocean pill theme toggle (Deep Ocean Dark <-> Clean Ocean Mist Light). */
export function ThemeToggle({ className }) {
  const { theme, toggleTheme } = useTheme();
  const isLight = theme === "light";
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isLight ? "Switch to Deep Ocean dark theme" : "Switch to Deep Ocean light theme"}
      title={isLight ? "Switch to dark theme" : "Switch to light theme"}
      className={cn(
        "relative inline-flex h-10 w-[72px] shrink-0 items-center justify-between rounded-full border border-line-strong bg-deep/80 p-1 text-mist transition-colors hover:border-glow/60 cursor-pointer",
        className
      )}
    >
      <motion.span
        aria-hidden="true"
        className="absolute left-1 top-1 h-8 w-8 rounded-full bg-gradient-to-br from-[#0E7490] to-[#22D3C5] shadow-[0_4px_14px_-2px_rgb(34_211_197/0.6)]"
        animate={{ x: isLight ? 30 : 0 }}
        transition={{ type: "spring", stiffness: 420, damping: 30 }}
      />
      <span className="relative z-10 flex h-8 w-8 items-center justify-center">
        <Moon className={cn("h-3.5 w-3.5 transition-colors", !isLight ? "text-[#061F27]" : "text-mist")} aria-hidden="true" />
      </span>
      <span className="relative z-10 flex h-8 w-8 items-center justify-center">
        <Sun className={cn("h-3.5 w-3.5 transition-colors", isLight ? "text-[#061F27]" : "text-mist")} aria-hidden="true" />
      </span>
    </button>
  );
}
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

function getServerSnapshot() {
  return "dark";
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

export function ThemeProvider({ children }) {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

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
              ? { background: "#FAF7F2", border: "1px solid rgba(181,139,97,0.35)", color: "#332C27" }
              : { background: "#28221D", border: "1px solid rgba(214,166,107,0.34)", color: "#F7F2EA" },
        }}
      />
    </ThemeCtx.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeCtx);
}

/** Animated Sandstone pill theme toggle (Dark Charcoal + Champagne Gold <-> Light Warm Cream + Coffee). */
export function ThemeToggle({ className }) {
  const { theme, toggleTheme } = useTheme();
  const isLight = theme === "light";
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isLight ? "Switch to Sandstone dark theme" : "Switch to Sandstone light theme"}
      title={isLight ? "Switch to dark theme" : "Switch to light theme"}
      className={cn(
        "relative inline-flex h-10 w-[72px] shrink-0 items-center justify-between rounded-full border border-line-strong bg-deep/80 p-1 text-mist transition-colors hover:border-glow/60 cursor-pointer",
        className
      )}
    >
      <motion.span
        aria-hidden="true"
        className="absolute left-1 top-1 h-8 w-8 rounded-full bg-gradient-to-br from-[#B58B61] to-[#D6A66B] shadow-[0_4px_14px_-2px_rgb(181_139_97/0.7)]"
        animate={{ x: isLight ? 30 : 0 }}
        transition={{ type: "spring", stiffness: 420, damping: 30 }}
      />
      <span className="relative z-10 flex h-8 w-8 items-center justify-center">
        <Moon className={cn("h-3.5 w-3.5 transition-colors", !isLight ? "text-[#211C18]" : "text-mist")} aria-hidden="true" />
      </span>
      <span className="relative z-10 flex h-8 w-8 items-center justify-center">
        <Sun className={cn("h-3.5 w-3.5 transition-colors", isLight ? "text-[#211C18]" : "text-mist")} aria-hidden="true" />
      </span>
    </button>
  );
}
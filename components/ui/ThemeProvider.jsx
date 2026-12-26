"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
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
              ? { background: "#FFFFFF", border: "1px solid rgba(124,58,237,0.22)", color: "#0B1020" }
              : { background: "#141F38", border: "1px solid rgba(167,139,250,0.3)", color: "#F4F6FB" },
        }}
      />
    </ThemeCtx.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeCtx);
}

export function ThemeToggle({ className }) {
  const { theme, toggleTheme } = useTheme();
  const isLight = theme === "light";
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isLight ? "Switch to Midnight Indigo dark theme" : "Switch to Ice White light theme"}
      title={isLight ? "Switch to dark theme" : "Switch to light theme"}
      className={cn(
        "inline-flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-deep/60 text-mist transition-colors hover:border-line-strong hover:text-frost cursor-pointer",
        className
      )}
    >
      {isLight ? <Moon className="h-4 w-4 text-electric" aria-hidden="true" /> : <Sun className="h-4 w-4 text-aqua" aria-hidden="true" />}
    </button>
  );
}

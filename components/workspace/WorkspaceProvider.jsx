"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { api, ApiClientError } from "@/lib/api-client/client";
import { buildWorkspace } from "@/lib/adapters";
import { ErrorState, LoadingSkeleton } from "@/components/ui/States";

const Ctx = createContext(null);

/**
 * Loads the role-scoped dashboard snapshot from GET /api/workspace (same-origin, cookie session; RLS decides the rows),
 * adapts it to the UI vocabulary, and exposes it to the pages. No Supabase client runs in the browser.
 */
export function WorkspaceProvider({ children }) {
  const [state, setState] = useState({ status: "loading", raw: null, error: null });
  const alive = useRef(true);
  const router = useRouter();
  const routerRef = useRef(router); // keep `load`/`act` identity stable: the effect below must run exactly once per mount
  routerRef.current = router;

  const load = useCallback(async () => {
    try {
      const { data } = await api.get("/workspace");
      if (alive.current) setState({ status: "ready", raw: data, error: null });
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 401) { routerRef.current.replace("/login"); return; }
      // A failed background refresh keeps the last good data on screen and reports the problem instead of blanking the page.
      if (alive.current) setState((s) => (s.raw ? { ...s, status: "ready", error } : { status: "error", raw: null, error }));
    }
  }, []);

  useEffect(() => { alive.current = true; load(); return () => { alive.current = false; }; }, [load]);

  const retry = useCallback(() => { setState({ status: "loading", raw: null, error: null }); load(); }, [load]);

  /**
   * Run a mutation. Success feedback (toast) and the data refresh happen ONLY after the server confirmed; on failure the
   * server's message is shown and the error is returned so forms can show field errors (error.details).
   */
  const act = useCallback(async (fn, { success, refresh = true } = {}) => {
    try {
      const result = await fn();
      if (refresh) await load();
      if (success) toast.success(success);
      return { ok: true, data: result?.data ?? result };
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 401) { routerRef.current.replace("/login"); return { ok: false, error }; }
      toast.error(error?.message || "The action could not be completed");
      return { ok: false, error };
    }
  }, [load]);

  const dataset = useMemo(() => (state.raw ? buildWorkspace(state.raw) : null), [state.raw]);
  const value = useMemo(() => ({ status: state.status, error: state.error, dataset, refresh: load, retry, act }), [state, dataset, load, retry, act]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Context for chrome that renders before data arrives (e.g. the notifications menu). May be null while loading. */
export function useWorkspaceState() { return useContext(Ctx); }

/** Pages call this; it is only reachable once <WorkspaceGate> has confirmed data is ready. */
export function useData() {
  const ctx = useContext(Ctx);
  if (!ctx?.dataset) throw new Error("useData must be used inside a ready WorkspaceGate");
  return { ...ctx.dataset, refresh: ctx.refresh, act: ctx.act };
}

/** Shows the existing skeleton while loading and the existing ErrorState (with retry) on failure; otherwise the page. */
export function WorkspaceGate({ children }) {
  const ctx = useContext(Ctx);
  if (!ctx || ctx.status === "loading") return <LoadingSkeleton />;
  if (ctx.status === "error" || !ctx.dataset) {
    return <ErrorState title="Your dashboard couldn't load" description={ctx?.error?.message || "Check your connection and try again."} onRetry={ctx?.retry} />;
  }
  const truncated = ctx.dataset.truncated;
  return (
    <>
      {truncated.length > 0 && (
        <p role="status" className="mb-4 rounded-xl border border-warn/30 bg-warn/10 px-4 py-2 text-sm text-warn">
          Showing the first 1,000 records for: {truncated.join(", ").replaceAll("_", " ")}. Use search and filters to narrow results.
        </p>
      )}
      {children}
    </>
  );
}

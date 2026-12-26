"use client";

import { createContext, useContext } from "react";

const ViewerContext = createContext(null);

/** Exposes the server-verified viewer (name, role, ...) to dashboard client components. */
export function ViewerProvider({ viewer, children }) {
  return <ViewerContext.Provider value={viewer}>{children}</ViewerContext.Provider>;
}

export const useViewer = () => useContext(ViewerContext);

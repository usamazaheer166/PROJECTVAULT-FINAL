"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** True after hydration; safe alternative to setState-in-effect for portals. */
export function useMounted() {
  return useSyncExternalStore(subscribe, () => true, () => false);
}

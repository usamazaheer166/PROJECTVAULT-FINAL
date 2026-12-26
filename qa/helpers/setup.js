import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/react";

afterEach(() => cleanup());

// next/link needs the App Router context; a plain anchor is enough for behaviour tests.
vi.mock("next/link", async () => {
  const React = await import("react");
  return { default: ({ href, children, ...rest }) => React.createElement("a", { href, ...rest }, children) };
});
// sonner toasts are asserted through this spy where needed.
vi.mock("sonner", () => ({ Toaster: () => null, toast: { info: vi.fn(), success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

// jsdom has no IntersectionObserver/matchMedia; the animated components (Reveal, tables, counters) use them. Report
// everything as "visible" so content renders immediately in tests.
if (typeof globalThis.IntersectionObserver === "undefined") {
  globalThis.IntersectionObserver = class {
    constructor(cb) { this.cb = cb; }
    observe(el) { queueMicrotask(() => this.cb([{ isIntersecting: true, target: el, intersectionRatio: 1 }], this)); }
    unobserve() {} disconnect() {} takeRecords() { return []; }
  };
}
if (typeof window !== "undefined" && !window.matchMedia) {
  window.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false });
}

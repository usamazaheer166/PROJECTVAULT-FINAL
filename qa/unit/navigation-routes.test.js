import { describe, it, expect } from "vitest";
import { PUBLIC_NAV, DASHBOARD_NAV } from "@/lib/navigation";
import { appRoutes } from "../helpers/paths";

const routes = new Set(appRoutes());

describe("navigation config points at real pages", () => {
  it("public nav", () => { for (const n of PUBLIC_NAV) expect(routes.has(n.href), n.href).toBe(true); });
  for (const role of ["student", "supervisor", "admin"]) {
    it(`${role} sidebar`, () => { for (const n of DASHBOARD_NAV[role]) expect(routes.has(n.href), n.href).toBe(true); });
  }
  it("every role has an index page that redirects (page.js exists)", () => {
    for (const r of ["/student", "/supervisor", "/admin"]) expect(routes.has(r)).toBe(true);
  });
  it("discovers 37 page routes (34 Phase 3 + /admin/contact, /admin/departments, /admin/sessions)", () => {
    expect(routes.size).toBe(37);
  });
});

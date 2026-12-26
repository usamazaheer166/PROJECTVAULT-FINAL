import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const walk = (dir) => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const sources = ["app", "components", "lib"].flatMap(walk).filter((f) => /\.(js|jsx)$/.test(f));

test("authenticated code never imports mock/fixture data (only the public landing demo may)", () => {
  const offenders = sources
    .filter((f) => !f.startsWith(join("lib", "fixtures")) && !f.startsWith(join("components", "landing")))
    .filter((f) => /lib\/fixtures|mock-data|lib\/demo|demoAction/.test(readFileSync(f, "utf8")));
  assert.deepEqual(offenders, []);
});

test("the old mock modules are gone from lib/ root", () => {
  const root = readdirSync("lib");
  for (const gone of ["mock-data.js", "data.js", "demo.js"]) assert.ok(!root.includes(gone), `${gone} must not exist`);
});

test("no CLIENT component ('use client') talks to Supabase directly except the cookie-session browser helper; data goes through /api", () => {
  const offenders = sources
    .filter((f) => !f.startsWith(join("app", "api")))
    .filter((f) => /^["']use client["']/m.test(readFileSync(f, "utf8").slice(0, 200)))
    .filter((f) => /@supabase\/supabase-js|lib\/supabase\/(admin|server)/.test(readFileSync(f, "utf8")));
  assert.deepEqual(offenders, []);
});

test("service-role client is imported only by server-only code paths", () => {
  const importers = sources.filter((f) => /lib\/supabase\/admin/.test(readFileSync(f, "utf8")) && !f.startsWith(join("lib", "supabase")));
  // allowed: server actions, the register Server Component, the contact/cron services (lazy dynamic import), tests
  for (const f of importers) {
    const text = readFileSync(f, "utf8");
    assert.ok(!/^["']use client["']/m.test(text.slice(0, 200)), `${f} is a client component importing the admin client`);
  }
});

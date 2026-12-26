// HTTP smoke test against a RUNNING production server. Start one first: npm run build && npx next start -p 3100
// Usage: QA_BASE_URL=http://localhost:3100 node qa/smoke/http-smoke.mjs
import fs from "node:fs";
import path from "node:path";

const base = process.env.QA_BASE_URL || "http://localhost:3100";
const root = path.resolve(import.meta.dirname, "../..");
const results = [];
const rec = (id, title, ok, detail = "", kind = "FAIL") => {
  results.push({ id, title, status: ok ? "PASS" : kind, detail });
  console.log(`${ok ? "PASS" : kind}`.padEnd(8) + `${id}  ${title}${detail ? "  -> " + detail : ""}`);
};

// 1. Public marketing & auth routes return 200
for (const r of ["/", "/about", "/features", "/how-it-works", "/contact", "/login", "/register", "/forgot-password", "/reset-password"]) {
  const res = await fetch(base + r, { redirect: "manual" });
  rec("PUB " + r, `GET ${r} -> ${res.status}`, res.status === 200, String(res.status));
}

// 2. Protected role portals redirect unauthenticated callers to /login
for (const r of [
  "/student/dashboard", "/student/projects", "/student/team",
  "/supervisor/dashboard", "/supervisor/projects", "/supervisor/evaluations",
  "/admin/dashboard", "/admin/users", "/admin/contact", "/admin/departments", "/admin/sessions",
]) {
  const res = await fetch(base + r, { redirect: "manual" });
  const loc = res.headers.get("location") || "";
  const ok = [301, 302, 307, 308].includes(res.status) && loc.includes("/login");
  rec("AUTH " + r, `Unauthenticated ${r} redirects to /login`, ok, `${res.status} ${loc}`);
}

// 3. Unknown URL returns 404
const nf = await fetch(base + "/definitely-not-a-page");
rec("N1", "Unknown URL returns 404", nf.status === 404, String(nf.status));

// 4. Protected APIs return 401 without session
for (const ep of ["/api/workspace", "/api/projects", "/api/contact", "/api/departments", "/api/academic-sessions"]) {
  const res = await fetch(base + ep);
  rec("API " + ep, `GET ${ep} -> 401 without session`, res.status === 401, String(res.status));
}

// 5. CSRF protection on public POST /api/contact
const crossOrigin = await fetch(base + "/api/contact", {
  method: "POST",
  headers: { "content-type": "application/json", origin: "https://evil.example" },
  body: JSON.stringify({ name: "Test", email: "a@b.com", subject: "Hi", message: "Long enough message here." }),
});
rec("CSRF1", "Cross-origin POST /api/contact refused (403)", crossOrigin.status === 403, String(crossOrigin.status));

const noOrigin = await fetch(base + "/api/contact", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ name: "Test", email: "a@b.com", subject: "Hi", message: "Long enough message here." }),
});
rec("CSRF2", "Origin-less POST /api/contact refused (403)", noOrigin.status === 403, String(noOrigin.status));

const badPayload = await fetch(base + "/api/contact", {
  method: "POST",
  headers: { "content-type": "application/json", origin: base },
  body: JSON.stringify({ name: "A", email: "bad..email@x.com", subject: "x", message: "too short" }),
});
rec("VAL1", "Same-origin invalid POST /api/contact returns 422", badPayload.status === 422, String(badPayload.status));

// 6. Security headers
const h = (await fetch(base + "/")).headers;
rec("H1", "X-Content-Type-Options: nosniff", h.get("x-content-type-options") === "nosniff", String(h.get("x-content-type-options")));
rec("H2", "Clickjacking protection (X-Frame-Options: DENY)", h.get("x-frame-options") === "DENY", String(h.get("x-frame-options")));
rec("H3", "Content-Security-Policy present", Boolean(h.get("content-security-policy")));
rec("H4", "Referrer-Policy present", Boolean(h.get("referrer-policy")));
rec("H5", "Permissions-Policy present", Boolean(h.get("permissions-policy")));
rec("H6", "X-Powered-By disabled", !h.get("x-powered-by"), String(h.get("x-powered-by") || "absent"));

const out = { base, at: new Date().toISOString(), results };
fs.mkdirSync(path.join(root, "qa/results"), { recursive: true });
fs.writeFileSync(path.join(root, "qa/results/http-smoke-last-run.json"), JSON.stringify(out, null, 2));
const c = (s) => results.filter((r) => r.status === s).length;
console.log(`\n${results.length} checks: ${c("PASS")} pass, ${c("FINDING")} findings, ${c("FAIL")} fail`);
process.exit(c("FAIL") ? 1 : 0);

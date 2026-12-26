// Static, non-destructive security/hygiene audit of the Next.js app. Usage: node qa/security/static-audit.mjs
// Exit code 1 if any check FAILS. "FINDING" = known gap recorded in SECURITY_AUDIT_REPORT.md.
import fs from "node:fs";
import path from "node:path";
const root = path.resolve(import.meta.dirname, "../..");
const files = [];
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
  if (["node_modules", ".next", "qa", ".git"].includes(e.name)) continue;
  const p = path.join(d, e.name); e.isDirectory() ? walk(p) : /\.(js|jsx|mjs)$/.test(e.name) && files.push(p); } };
for (const d of ["app", "components", "lib"]) walk(path.join(root, d));
const src = files.map((f) => [path.relative(root, f), fs.readFileSync(f, "utf8")]);
const grep = (re) => src.flatMap(([f, t]) => t.split("\n").map((l, i) => re.test(l) ? `${f}:${i + 1}` : null).filter(Boolean));
const results = [];
const check = (id, title, ok, detail = "", kind = "FAIL") => results.push({ id, title, status: ok ? "PASS" : kind, detail });

check("S01", "No dangerouslySetInnerHTML / innerHTML / eval / document.write", grep(/dangerouslySetInnerHTML|\.innerHTML|\beval\(|new Function\(|document\.write/).length === 0, grep(/dangerouslySetInnerHTML|\.innerHTML|\beval\(/).join(", "));
const secretHits = grep(/sk_live|eyJhbGciOi|BEGIN (RSA )?PRIVATE KEY|api[_-]?key\s*[:=]\s*["'][A-Za-z0-9]/i);
const serviceRoleFiles = src.filter(([, t]) => /service_role|SUPABASE_SERVICE/i.test(t.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "")));
const unguarded = serviceRoleFiles.filter(([, t]) => !/^import "server-only";/m.test(t) || /^["']use client["']/m.test(t)).map(([f]) => f);
check("S02", "No hard-coded secrets; service-role references only in server-only modules (never client code)", secretHits.length === 0 && unguarded.length === 0, [...secretHits, ...unguarded].join(", "));
check("S03", "No browser storage of tokens (localStorage/sessionStorage) in code (comments ignored)", grep(/^(?!\s*(\*|\/\/|\/\*)).*(localStorage|sessionStorage)/).length === 0, grep(/^(?!\s*(\*|\/\/|\/\*)).*(localStorage|sessionStorage)/).join(", "));
check("S04", "No native alert/confirm/prompt (GEMINI.md rule)", grep(/\b(window\.)?(alert|confirm|prompt)\(/).length === 0);
const envInClients = src.filter(([f, t]) => /^["']use client["']/m.test(t) && /process\.env\.(?!NEXT_PUBLIC_)/.test(t)).map(([f]) => f);
check("S05", "Client components read no non-NEXT_PUBLIC environment variables", envInClients.length === 0, envInClients.join(", "));
check("S06", "External links use rel=noopener when target=_blank", grep(/target="_blank"/).length === 0 || grep(/target="_blank"(?![^>]*noopener)/).length === 0);

const hasGuard = ["middleware.js", "proxy.js", "src/middleware.js", "src/proxy.js"].some((f) => fs.existsSync(path.join(root, f)));
check("S10", "Route protection (proxy/middleware) exists for /student, /supervisor, /admin", hasGuard, "no proxy.js/middleware.js: all dashboards openly reachable (SEC-001)", "FINDING");
const layouts = ["student", "supervisor", "admin"].map((r) => fs.readFileSync(path.join(root, "app", r, "layout.js"), "utf8"));
check("S11", "Dashboard layouts perform a server-side session/role check", layouts.every((t) => /getUser|getSession|redirect\(|auth/.test(t)), "layouts only render DashboardLayout (SEC-001)", "FINDING");
const cfg = fs.readFileSync(path.join(root, "next.config.mjs"), "utf8");
check("S12", "next.config sets security headers (CSP, X-Frame-Options, nosniff, Referrer-Policy)", /headers\s*\(/.test(cfg), "no headers() configured (SEC-003)", "FINDING");
check("S13", "poweredByHeader disabled", /poweredByHeader\s*:\s*false/.test(cfg), "X-Powered-By: Next.js is sent (SEC-004)", "FINDING");
const gi = fs.readFileSync(path.join(root, ".gitignore"), "utf8");
check("S14", ".gitignore ignores .env files but still allows .env.example", !/^\.env\*$/m.test(gi) || /!\.env\.example/.test(gi), "pattern `.env*` also ignores .env.example (BUG-011)", "FINDING");
check("S15", "No API route handlers or server actions exist yet (nothing to rate-limit/validate)", grep(/["']use server["']/).length === 0 && !fs.existsSync(path.join(root, "app/api")), "informational: API/server actions BLOCKED pending Cloud 3", "PASS");
const auth = fs.readFileSync(path.join(root, "components/auth/AuthForms.jsx"), "utf8");
check("S16", "Register form never submits a role field", !/name="role"/.test(auth));
check("S17", "Auth integration comment does not rely on client-supplied role", !/role:\s*"student"/.test(auth), "comment suggests sending role in signUp metadata; DB ignores it (safe) but remove to avoid copy-paste (BUG-012)", "FINDING");

let fail = 0, finding = 0;
for (const r of results) { if (r.status === "FAIL") fail++; if (r.status === "FINDING") finding++; console.log(`${r.status.padEnd(7)} ${r.id}  ${r.title}${r.detail ? "\n          -> " + r.detail : ""}`); }
console.log(`\n${results.length} checks: ${results.filter((r) => r.status === "PASS").length} pass, ${finding} findings, ${fail} fail`);
fs.mkdirSync(path.join(root, "qa/results"), { recursive: true });
fs.writeFileSync(path.join(root, "qa/results/static-audit-last-run.json"), JSON.stringify(results, null, 2));
process.exit(fail ? 1 : 0);

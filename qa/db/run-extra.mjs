// Runs the author's migrations + helpers, then the QA extra SQL, on PGlite (same harness as supabase/tests/runner).
// Usage: QA_DB_DIR=/path/to/supabase node qa/db/run-extra.mjs
import { createRequire } from "node:module";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
const dbDir = process.env.QA_DB_DIR || path.resolve(import.meta.dirname, "../../supabase");
const req = createRequire(path.join(dbDir, "tests/runner/package.json"));
const { PGlite } = req("@electric-sql/pglite");
const read = (p) => readFileSync(p, "utf8");
const db = new PGlite();
await db.exec(read(path.join(dbDir, "tests/support/mock_supabase.sql")));
for (const f of readdirSync(path.join(dbDir, "migrations")).filter((f) => f.endsWith(".sql")).sort()) await db.exec(read(path.join(dbDir, "migrations", f)));
await db.exec(read(path.join(dbDir, "tests/support/test_helpers.sql")));
const notices = [];
let failed = false;
try { await db.exec(read(path.join(import.meta.dirname, "06_qa_security_introspection.sql")), { onNotice: (n) => notices.push(n.message) }); }
catch (e) { failed = true; console.log("ERROR:", e.message); try { await db.exec("rollback"); } catch {} }
notices.forEach((m) => console.log(m));
console.log(`\n${notices.filter((m) => m.startsWith("PASS")).length} passed, ${failed ? "1 FAILED (stopped at first failure)" : "0 failed"}`);
process.exit(failed ? 1 : 0);

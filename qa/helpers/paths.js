import fs from "node:fs";
import path from "node:path";
export const APP_ROOT = path.resolve(__dirname, "../..");
/** Walk `app/` and return the URL routes that have a page.js (route groups removed). */
export function appRoutes() {
  const out = [];
  const walk = (dir, segs) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) {
        const group = /^\(.*\)$/.test(e.name);
        walk(path.join(dir, e.name), group ? segs : [...segs, e.name]);
      } else if (e.name === "page.js") out.push("/" + segs.join("/"));
    }
  };
  walk(path.join(APP_ROOT, "app"), []);
  return out.sort();
}
/** Concatenated SQL of every migration, in order. */
export function migrationsSql() {
  const candidates = [process.env.QA_DB_DIR, path.resolve(APP_ROOT, "../supabase"), path.resolve(APP_ROOT, "supabase")].filter(Boolean);
  for (const base of candidates) {
    const dir = path.join(base, "migrations");
    if (fs.existsSync(dir)) return fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort().map((f) => fs.readFileSync(path.join(dir, f), "utf8")).join("\n");
  }
  return null;
}
/** Returns {constraintName: [values]} for `check (col in ('a','b'))` constraints. */
export function dbEnums(sql) {
  const flat = sql.replace(/\s+/g, " ");
  const re = /constraint (\w+) check ?\( ?(\w+) in ?\(([^)]*)\)/g;
  const out = {};
  let m;
  while ((m = re.exec(flat))) out[m[1]] = m[3].split(",").map((s) => s.trim().replace(/^'|'$/g, ""));
  return out;
}

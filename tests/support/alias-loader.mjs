// Resolves the "@/..." path alias (jsconfig) and extension-less relative imports for node:test.
import { pathToFileURL } from "node:url";
import path from "node:path";
import fs from "node:fs";

const root = path.resolve(import.meta.dirname, "../..");

export async function resolve(specifier, context, next) {
  if (specifier.startsWith("@/")) {
    const base = path.join(root, specifier.slice(2));
    for (const candidate of [base, `${base}.js`, `${base}.jsx`]) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return next(pathToFileURL(candidate).href, context);
    }
  }
  return next(specifier, context);
}

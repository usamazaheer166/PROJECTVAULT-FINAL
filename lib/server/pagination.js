/**
 * Pagination, sorting and filter parsing for list endpoints.
 * Sort columns come from a per-endpoint allow-list: query params are NEVER used as raw column names.
 */
import { validationFailed } from "./errors.js";
import { isIsoDate, isUuid } from "./validation.js";

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

function intParam(sp, name, def, min, max) {
  const raw = sp.get(name);
  if (raw == null || raw === "") return def;
  if (!/^\d+$/.test(raw)) throw validationFailed([{ field: name, message: "must be a positive integer" }]);
  const n = Number(raw);
  if (n < min || n > max) throw validationFailed([{ field: name, message: `must be between ${min} and ${max}` }]);
  return n;
}

/**
 * @param {URLSearchParams} sp
 * @param {{ sortable: string[], defaultSort: string, defaultDir?: "asc"|"desc", maxPageSize?: number }} cfg
 */
export function parsePagination(sp, cfg) {
  const maxSize = cfg.maxPageSize || MAX_PAGE_SIZE;
  const page = intParam(sp, "page", 1, 1, 100000);
  const pageSize = intParam(sp, "pageSize", DEFAULT_PAGE_SIZE, 1, maxSize);
  const sortBy = sp.get("sortBy") || cfg.defaultSort;
  if (!cfg.sortable.includes(sortBy)) {
    throw validationFailed([{ field: "sortBy", message: `must be one of: ${cfg.sortable.join(", ")}` }]);
  }
  const dir = (sp.get("sortDir") || cfg.defaultDir || "desc").toLowerCase();
  if (dir !== "asc" && dir !== "desc") throw validationFailed([{ field: "sortDir", message: "must be asc or desc" }]);
  const from = (page - 1) * pageSize;
  return { page, pageSize, from, to: from + pageSize - 1, sortBy, ascending: dir === "asc", sortDir: dir };
}

/** Apply stable ordering (primary + id tiebreaker) and the range to a supabase-js query. */
export function applyPaging(query, p) {
  return query.order(p.sortBy, { ascending: p.ascending }).order("id", { ascending: true }).range(p.from, p.to);
}

export function pageMeta(p, total) {
  const totalPages = total == null ? null : Math.max(1, Math.ceil(total / p.pageSize));
  return {
    pagination: { page: p.page, pageSize: p.pageSize, total, totalPages, hasMore: total == null ? null : p.page < totalPages },
    sort: { sortBy: p.sortBy, sortDir: p.sortDir },
  };
}

export function uuidParam(sp, name) {
  const val = sp.get(name);
  if (val == null || val === "") return null;
  if (!isUuid(val)) throw validationFailed([{ field: name, message: "must be a valid UUID" }]);
  return val.toLowerCase();
}

export function enumParam(sp, name, allowed) {
  const val = sp.get(name);
  if (val == null || val === "") return null;
  const parts = val.split(",").map((s) => s.trim()).filter(Boolean);
  const bad = parts.filter((x) => !allowed.includes(x));
  if (bad.length) throw validationFailed([{ field: name, message: `invalid value(s): ${bad.join(", ")}. Allowed: ${allowed.join(", ")}` }]);
  return parts;
}

export function dateParam(sp, name) {
  const val = sp.get(name);
  if (val == null || val === "") return null;
  if (!isIsoDate(val)) throw validationFailed([{ field: name, message: "must be a valid date (YYYY-MM-DD)" }]);
  return val;
}

export function boolParam(sp, name) {
  const val = sp.get(name);
  if (val == null || val === "") return null;
  if (val !== "true" && val !== "false") throw validationFailed([{ field: name, message: "must be true or false" }]);
  return val === "true";
}

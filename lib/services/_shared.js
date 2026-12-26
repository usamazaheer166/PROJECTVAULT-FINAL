import { assertDb } from "../server/errors.js";
import { notFound } from "../server/errors.js";

/** Await a supabase query expected to return one row; 404 if RLS/filters hide it. */
export async function one(query, what, context) {
  const res = assertDb(await query.maybeSingle(), context || what);
  if (!res.data) throw notFound(what);
  return res.data;
}

/** Await a list query, return { rows, total }. */
export async function many(query, context) {
  const res = assertDb(await query, context);
  return { rows: res.data || [], total: res.count ?? null };
}

/** Convert camelCase body keys to DB snake_case using an explicit allow-list map (no dynamic keys). */
export function mapFields(body, map) {
  const out = {};
  for (const [from, to] of Object.entries(map)) {
    if (Object.prototype.hasOwnProperty.call(body, from)) out[to] = body[from];
  }
  return out;
}

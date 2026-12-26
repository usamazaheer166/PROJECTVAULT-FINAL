/**
 * Minimal chainable fake of the supabase-js query builder + storage, for UNIT tests.
 * It never talks to a database: results come from a resolver function the test supplies.
 * (These are MOCKED tests — see API_TEST_REPORT.md. They do not prove RLS behaviour.)
 */
class Query {
  constructor(db, table) {
    this.db = db;
    this.call = { table, action: "select", filters: [], order: [], range: null, limit: null, values: null, cols: null, head: false, returning: false, single: false };
  }
  select(cols, opts) {
    if (["insert", "update", "delete"].includes(this.call.action)) this.call.returning = true;
    else this.call.action = "select";
    this.call.cols = cols;
    if (opts?.head) this.call.head = true;
    if (opts?.count) this.call.count = opts.count;
    return this;
  }
  insert(v) { this.call.action = "insert"; this.call.values = v; return this; }
  update(v) { this.call.action = "update"; this.call.values = v; return this; }
  delete() { this.call.action = "delete"; return this; }
  order(col, o) { this.call.order.push([col, o]); return this; }
  range(a, b) { this.call.range = [a, b]; return this; }
  limit(n) { this.call.limit = n; return this; }
  maybeSingle() { this.call.single = true; return this; }
  single() { this.call.single = true; return this; }
  then(res, rej) { return this._run().then(res, rej); }
  async _run() {
    this.db.calls.push(this.call);
    const out = await this.db.resolver(this.call);
    if (!out) throw new Error(`Unplanned query: ${this.call.action} ${this.call.table} ${JSON.stringify(this.call.filters)}`);
    if (this.call.single && Array.isArray(out.data)) return { ...out, data: out.data[0] ?? null };
    return out;
  }
}
for (const op of ["eq", "neq", "in", "gte", "lte", "gt", "lt", "is", "or", "ilike", "not", "contains"]) {
  Query.prototype[op] = function (...args) { this.call.filters.push([op, ...args]); return this; };
}

export const hasFilter = (call, op, col, val) => call.filters.some((f) => f[0] === op && f[1] === col && (val === undefined || JSON.stringify(f[2]) === JSON.stringify(val)));

export function createFakeDb(resolver, storage = {}) {
  const db = {
    calls: [], storageCalls: [], resolver,
    from: (table) => new Query(db, table),
    rpc: (name, args) => {
      const q = new Query(db, `rpc:${name}`);
      q.call.action = "rpc"; q.call.values = args;
      return q;
    },
    storage: {
      from: (bucket) => {
        const rec = (name) => async (...args) => {
          db.storageCalls.push({ bucket, name, args });
          const h = storage[name];
          return h ? h(bucket, ...args) : { data: null, error: { message: `unplanned storage.${name}` } };
        };
        return { upload: rec("upload"), remove: rec("remove"), createSignedUrl: rec("createSignedUrl"), createSignedUploadUrl: rec("createSignedUploadUrl"), list: rec("list") };
      },
    },
    auth: {},
  };
  return db;
}

export const ids = {
  admin: "00000000-0000-4000-8000-000000000001",
  worker: "00000000-0000-4000-8000-000000000002",
  user: "00000000-0000-4000-8000-000000000003",
  user2: "00000000-0000-4000-8000-000000000004",
  project: "10000000-0000-4000-8000-000000000001",
  team: "20000000-0000-4000-8000-000000000001",
  milestone: "30000000-0000-4000-8000-000000000001",
  submission: "40000000-0000-4000-8000-000000000001",
  other: "50000000-0000-4000-8000-000000000001",
};

export function makeCtx(role, db, id) {
  const uid = id || ids[role];
  return Object.freeze({
    user: { id: uid, email: `${role}@example.edu` },
    profile: { id: uid, full_name: `Test ${role}`, email: `${role}@example.edu`, role, department_id: "60000000-0000-4000-8000-000000000001", account_status: "active" },
    role, supabase: db,
  });
}

/** Build a Request for route handlers. `as` selects the injected identity via a test header. */
export function req(method, url, { as, body, headers = {}, raw } = {}) {
  const h = new Headers(headers);
  // Browsers always send Origin on state-changing fetches; mirror that unless a test overrides/clears it.
  if (method !== "GET" && method !== "HEAD" && !h.has("origin") && !h.has("sec-fetch-site")) h.set("origin", "http://localhost");
  if (as) h.set("x-test-role", as);
  let payload = raw;
  if (body !== undefined) { h.set("content-type", "application/json"); payload = JSON.stringify(body); }
  return new Request(`http://localhost${url}`, { method, headers: h, body: payload });
}
export const params = (p) => ({ params: Promise.resolve(p) });
export const okRows = (rows, count) => ({ data: rows, error: null, count: count ?? (Array.isArray(rows) ? rows.length : null) });
export const dbErr = (code, message = "x") => ({ data: null, error: { code, message } });

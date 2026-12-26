/**
 * Minimal in-memory stand-in for Supabase Auth (GoTrue) + PostgREST, used ONLY by the test suite.
 * It emulates the behaviours this module depends on (including the DB rules: trigger-provisioned role "user",
 * profile column GRANTs, RLS own-row reads). It is NOT a substitute for testing against a real Supabase project.
 */
import http from "node:http";
import crypto from "node:crypto";

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
export const SERVICE_KEY = "service-role-test-key";
export const ANON_KEY = "anon-test-key";

export function makeJwt(user, { expSeconds = 3600 } = {}) {
  const now = Math.floor(Date.now() / 1000);
  return `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: user.id, email: user.email, role: "authenticated", aud: "authenticated", iat: now, exp: now + expSeconds, session_id: crypto.randomUUID() })}.sig`;
}

export function createMock() {
  const state = {
    users: new Map(), // id -> {id,email,password,confirmed,identities}
    profiles: new Map(), // id -> row
    departments: [
      { id: "11111111-1111-4111-8111-111111111111", department_name: "Computer Science", department_code: "CS", status: "active" },
      { id: "22222222-2222-4222-8222-222222222222", department_name: "Old Dept", department_code: "OD", status: "inactive" },
    ],
    log: [], // every request: {method,url,auth}
    signupBodies: [],
    revoked: new Set(),
    emailsSent: [],
    refresh: new Map(),
  };

  const publicUser = (u) => ({ id: u.id, aud: "authenticated", role: "authenticated", email: u.email, email_confirmed_at: u.confirmed ? new Date().toISOString() : null, identities: u.identities ?? [{ id: u.id }], app_metadata: {}, user_metadata: u.meta || {} });
  const sessionFor = (u, opts) => { const rt = `rt-${crypto.randomUUID()}`; state.refresh.set(rt, u.id); return { access_token: makeJwt(u, opts), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + (opts?.expSeconds ?? 3600), refresh_token: rt, user: publicUser(u) }; };

  state.addUser = ({ email, password = "Passw0rd!", role = "user", status = "active", confirmed = true, fullName = "Test User", departmentId = null, registrationNumber = null, profile = true }) => {
    const id = crypto.randomUUID();
    state.users.set(id, { id, email: email.toLowerCase(), password, confirmed, meta: { full_name: fullName } });
    if (profile) state.profiles.set(id, { id, email: email.toLowerCase(), full_name: fullName, role, account_status: status, department_id: departmentId, registration_number: registrationNumber, phone: null, avatar_url: null });
    return { id, email };
  };
  state.tokenFor = (id) => makeJwt(state.users.get(id));
  state.sessionFor = (id, opts) => sessionFor(state.users.get(id), opts);

  const userFromBearer = (req) => {
    const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    if (token === SERVICE_KEY || token === ANON_KEY) return { service: token === SERVICE_KEY };
    try {
      const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());
      if (payload.exp < Date.now() / 1000) return null;
      const u = state.users.get(payload.sub);
      return u && !state.revoked.has(u.id) ? { user: u } : null;
    } catch { return null; }
  };

  const readBody = (req) => new Promise((res) => { let d = ""; req.on("data", (c) => (d += c)); req.on("end", () => { try { res(d ? JSON.parse(d) : {}); } catch { res({}); } }); });
  const send = (res, status, body, headers = {}) => { res.writeHead(status, { "content-type": "application/json", ...headers }); res.end(body === undefined ? "" : JSON.stringify(body)); };
  const err = (res, status, code, msg) => send(res, status, { code: status, error_code: code, msg });

  const filterRows = (rows, params) => {
    let out = rows;
    for (const [k, v] of params) {
      if (["select", "order", "limit"].includes(k)) continue;
      const m = /^eq\.(.*)$/.exec(v);
      if (m) out = out.filter((r) => String(r[k]) === m[1]);
    }
    return out;
  };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://x");
    const bearer = userFromBearer(req);
    state.log.push({ method: req.method, path: url.pathname, search: url.search, service: bearer?.service === true });
    const body = ["POST", "PUT", "PATCH"].includes(req.method) ? await readBody(req) : {};
    const p = url.pathname;

    if (p === "/auth/v1/token" && url.searchParams.get("grant_type") === "password") {
      const u = [...state.users.values()].find((x) => x.email === String(body.email).toLowerCase());
      if (!u || u.password !== body.password) return err(res, 400, "invalid_credentials", "Invalid login credentials");
      if (!u.confirmed) return err(res, 400, "email_not_confirmed", "Email not confirmed");
      state.revoked.delete(u.id); // a fresh login after global sign-out is valid
      return send(res, 200, sessionFor(u));
    }
    if (p === "/auth/v1/token" && url.searchParams.get("grant_type") === "refresh_token") {
      const uid = state.refresh.get(body.refresh_token);
      if (!uid || !state.users.has(uid)) return err(res, 400, "refresh_token_not_found", "Invalid Refresh Token");
      state.refresh.delete(body.refresh_token); // rotation
      return send(res, 200, sessionFor(state.users.get(uid)));
    }
    if (p === "/auth/v1/signup") {
      state.signupBodies.push(body);
      const email = String(body.email).toLowerCase();
      const existing = [...state.users.values()].find((x) => x.email === email);
      if (existing) return send(res, 200, publicUser({ id: crypto.randomUUID(), email, confirmed: false, identities: [] })); // obfuscated, like Supabase with confirmations on
      const added = state.addUser({ email, password: body.password, confirmed: state.autoConfirm === true, fullName: body.data?.full_name || "" }); // trigger: role user, metadata role ignored
      state.emailsSent.push({ type: "signup", to: email });
      const u = state.users.get(added.id);
      return send(res, 200, state.autoConfirm ? { ...sessionFor(u) } : publicUser(u));
    }
    if (p === "/auth/v1/user" && req.method === "GET") return bearer?.user ? send(res, 200, publicUser(bearer.user)) : err(res, 401, "session_not_found", "Invalid JWT");
    if (p === "/auth/v1/user" && req.method === "PUT") {
      if (!bearer?.user) return err(res, 401, "session_not_found", "Invalid JWT");
      if (body.password) { if (body.password === bearer.user.password) return err(res, 422, "same_password", "same"); if (body.password.length < 8) return err(res, 422, "weak_password", "weak"); bearer.user.password = body.password; }
      return send(res, 200, publicUser(bearer.user));
    }
    if (p === "/auth/v1/logout") { if (bearer?.user && url.searchParams.get("scope") === "global") state.revoked.add(bearer.user.id); return send(res, 204); }
    if (p === "/auth/v1/recover") { state.emailsSent.push({ type: "recovery", to: body.email }); return send(res, 200, {}); }
    if (p === "/auth/v1/verify") return err(res, 403, "otp_expired", "Email link is invalid or has expired");
    if (p === "/auth/v1/.well-known/jwks.json") return send(res, 200, { keys: [] });
    const adminDelete = /^\/auth\/v1\/admin\/users\/(.+)$/.exec(p);
    if (adminDelete && req.method === "DELETE") { state.users.delete(adminDelete[1]); state.profiles.delete(adminDelete[1]); return send(res, 200, {}); }
    if (p === "/auth/v1/invite") {
      if (!bearer?.service) return err(res, 401, "not_admin", "not admin");
      const email = String(body.email).toLowerCase();
      if ([...state.users.values()].some((x) => x.email === email)) return err(res, 422, "email_exists", "A user with this email address has already been registered");
      const added = state.addUser({ email, password: crypto.randomUUID(), confirmed: false, fullName: body.data?.full_name || "" });
      state.emailsSent.push({ type: "invite", to: email });
      return send(res, 200, publicUser(state.users.get(added.id)));
    }

    // ---- PostgREST ----
    const rest = /^\/rest\/v1\/(\w+)$/.exec(p);
    const rpc = /^\/rest\/v1\/rpc\/(\w+)$/.exec(p);
    if (rpc) {
      const caller = bearer?.user && state.profiles.get(bearer.user.id);
      if (!caller || caller.role !== "admin" || caller.account_status !== "active") return send(res, 403, { code: "42501", message: "only an active admin can change roles" });
      if (rpc[1] === "admin_set_user_role") {
        if (body.p_user_id === caller.id) return send(res, 403, { code: "42501", message: "admins cannot change their own role" });
        const row = state.profiles.get(body.p_user_id); if (!row) return send(res, 404, { code: "P0002", message: "not found" });
        row.role = body.p_role; (state.audit ||= []).push({ actor: caller.id, target: row.id, role: body.p_role });
        return send(res, 200, row);
      }
      if (rpc[1] === "admin_update_profile_details") { const row = state.profiles.get(body.p_user_id); row.department_id = body.p_department_id; return send(res, 200, row); }
      return send(res, 404, {});
    }
    if (rest) {
      const table = rest[1];
      const caller = bearer?.user && state.profiles.get(bearer.user.id);
      if (table === "departments") {
        if (!bearer?.service && !bearer?.user) return send(res, 401, { code: "401", message: "no" });
        let rows = filterRows(state.departments, url.searchParams);
        if (!bearer?.service) rows = rows.filter((d) => d.status === "active");
        return send(res, 200, rows.map((d) => ({ id: d.id, department_name: d.department_name })));
      }
      if (table === "profiles") {
        const params = [...url.searchParams];
        const hydrate = (r) => ({ ...r, department: r.department_id ? state.departments.filter((d) => d.id === r.department_id).map((d) => ({ id: d.id, department_name: d.department_name, department_code: d.department_code }))[0] || null : null });
        if (req.method === "GET") {
          let rows = [...state.profiles.values()];
          if (!bearer?.service) rows = bearer?.user ? rows.filter((r) => r.id === bearer.user.id) : []; // RLS: own row only
          rows = filterRows(rows, params);
          return send(res, 200, rows.map(hydrate));
        }
        if (req.method === "PATCH") {
          let rows = [...state.profiles.values()];
          if (!bearer?.service) {
            if (!bearer?.user) return send(res, 401, { code: "401", message: "no" });
            rows = rows.filter((r) => r.id === bearer.user.id);
            const illegal = Object.keys(body).filter((k) => !["full_name", "phone", "avatar_url"].includes(k));
            if (illegal.length) return send(res, 403, { code: "42501", message: `permission denied for column ${illegal[0]}` }); // column GRANTs
          }
          rows = filterRows(rows, params);
          rows.forEach((r) => Object.assign(r, body));
          return send(res, 200, rows.map(hydrate));
        }
      }
    }
    return send(res, 404, { message: "mock: not found", path: p });
  });

  return {
    state,
    listen: (port = 0) => new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve(server.address().port))),
    close: () => new Promise((r) => server.close(r)),
  };
}

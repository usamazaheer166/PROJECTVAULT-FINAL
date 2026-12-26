/**
 * Route wrapper used by every Route Handler:
 *   authenticate → role check → rate limit → parse query/body → run handler → envelope errors.
 *
 *   export const POST = route({ roles: ["admin"], body: schema, rateLimit: "sensitive" }, async ({ ctx, body, params, query, request }) => created(...));
 *
 * Handlers return a Response (use ok/created/noContent). Anything thrown becomes the standard error envelope.
 */
import { getAuthContext, requireRole } from "./auth.js";
import { errorResponse } from "./responses.js";
import { readJson, validate, requireUuid } from "./validation.js";
import { hit, LIMITS } from "./rate-limit.js";
import { assertSameOrigin } from "./csrf.js";

function clientKey(request, ctx) {
  if (ctx?.user?.id) return `u:${ctx.user.id}`;
  const fwd = request.headers.get("x-forwarded-for") || "";
  return `ip:${fwd.split(",")[0].trim() || "unknown"}`;
}

/**
 * @param {{ roles?: string[], body?: object|((ctx:any)=>object), bodyOptions?: object, uuidParams?: string[],
 *           rateLimit?: keyof typeof LIMITS, auth?: boolean, rawBody?: boolean, csrf?: boolean }} options
 */
export function route(options, handler) {
  return async function routeHandler(request, routeCtx = {}) {
    try {
      if (options.csrf !== false) assertSameOrigin(request); // state-changing requests must be same-origin (lib/server/csrf.js)
      const params = routeCtx.params ? await routeCtx.params : {};
      for (const name of options.uuidParams || Object.keys(params)) {
        if (params[name] !== undefined) params[name] = requireUuid(params[name], name);
      }
      let ctx = null;
      if (options.auth !== false) {
        ctx = await getAuthContext(request);
        requireRole(ctx, options.roles);
      }
      const method = request.method.toUpperCase();
      const writes = method !== "GET" && method !== "HEAD";
      if (options.rateLimit || writes) {
        const cfg = LIMITS[options.rateLimit || "write"];
        hit(`${options.rateLimit || "write"}:${clientKey(request, ctx)}`, cfg.limit, cfg.windowMs);
      }
      const query = new URL(request.url).searchParams;
      let body;
      if (options.body) {
        const schema = typeof options.body === "function" ? options.body(ctx) : options.body;
        body = validate(await readJson(request), schema, options.bodyOptions);
      }
      return await handler({ request, ctx, params, query, body });
    } catch (err) {
      return errorResponse(err);
    }
  };
}

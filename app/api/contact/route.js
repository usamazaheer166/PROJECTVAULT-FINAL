// Public contact form. No session: protected by same-origin check, strict validation and a per-IP rate limit.
import { route } from "../../../lib/server/route.js";
import { created, ok } from "../../../lib/server/responses.js";
import * as svc from "../../../lib/services/contact.service.js";
import { contactBody } from "../../../lib/validations/contact.validation.js";

export const POST = route({ auth: false, rateLimit: "public", body: contactBody }, async ({ body }) =>
  created(await svc.createContactMessage(body), "Message received"));

export const GET = route({ roles: ["admin"] }, async ({ ctx, query }) => {
  const status = ["new", "read", "archived"].includes(query.get("status")) ? query.get("status") : undefined;
  return ok(await svc.listContactMessages(ctx, { status }), "Messages retrieved");
});

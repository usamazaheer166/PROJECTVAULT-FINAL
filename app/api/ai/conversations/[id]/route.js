import { route } from "../../../../../lib/server/route.js";
import { ok, noContent } from "../../../../../lib/server/responses.js";
import * as svc from "../../../../../lib/services/ai-chat.service.js";
import * as av from "../../../../../lib/validations/ai-chat.validation.js";

export const GET = route({}, async ({ ctx, params }) =>
  ok(await svc.getConversation(ctx, params.id))
);

export const PATCH = route({ body: av.updateConversationBody }, async ({ ctx, params, body }) =>
  ok(await svc.renameConversation(ctx, params.id, body), "Conversation renamed")
);

export const DELETE = route({}, async ({ ctx, params }) => {
  await svc.deleteConversation(ctx, params.id);
  return noContent();
});

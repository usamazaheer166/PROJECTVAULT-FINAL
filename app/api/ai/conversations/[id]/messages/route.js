import { route } from "../../../../../../lib/server/route.js";
import { ok, created } from "../../../../../../lib/server/responses.js";
import * as svc from "../../../../../../lib/services/ai-chat.service.js";
import * as av from "../../../../../../lib/validations/ai-chat.validation.js";

export const POST = route({ body: av.sendMessageBody, rateLimit: "ai" }, async ({ ctx, params, body }) =>
  created(await svc.sendMessage(ctx, params.id, body), "Reply generated")
);

export const DELETE = route({}, async ({ ctx, params }) =>
  ok(await svc.clearConversation(ctx, params.id), "Conversation cleared")
);

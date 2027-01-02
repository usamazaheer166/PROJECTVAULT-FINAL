import { route } from "../../../../lib/server/route.js";
import { ok, created } from "../../../../lib/server/responses.js";
import * as svc from "../../../../lib/services/ai-chat.service.js";
import * as av from "../../../../lib/validations/ai-chat.validation.js";

export const GET = route({}, async ({ ctx }) =>
  ok(await svc.listConversations(ctx))
);

export const POST = route({ body: av.createConversationBody }, async ({ ctx, body }) =>
  created(await svc.createConversation(ctx, body), "Conversation created")
);

import { one } from "./_shared.js";
import { assertDb, notFound } from "../server/errors.js";
import { generateGeminiReply, getGeminiConfig } from "../ai/gemini.js";
import { buildSystemInstruction, getRoleProfile } from "../ai/knowledge.js";
import { retrieveAuthorizedContext } from "../ai/context-retriever.js";

const isMissingTable = (err) => err?.code === "42P01" || /does not exist/i.test(err?.message || "");
const HISTORY_WINDOW = 16;

function deriveTitle(text) {
  const cleaned = String(text || "")
    .replace(/\s+/g, " ")
    .replace(/^[#>*\-\s]+/, "")
    .trim();
  if (!cleaned) return "New conversation";
  return cleaned.length > 64 ? `${cleaned.slice(0, 61).trim()}...` : cleaned;
}

export async function listConversations(ctx) {
  const cfg = getGeminiConfig();
  const profile = getRoleProfile(ctx.role);
  const res = await ctx.supabase
    .from("ai_conversations")
    .select("id, title, role_context, message_count, last_message_at, created_at, updated_at")
    .eq("user_id", ctx.user.id)
    .order("last_message_at", { ascending: false })
    .limit(50);

  if (isMissingTable(res.error)) {
    return {
      schemaReady: false,
      configured: cfg.configured,
      model: cfg.model,
      roleProfile: { key: profile.key, label: profile.label },
      suggestedQuestions: profile.suggestedQuestions,
      conversations: [],
    };
  }

  return {
    schemaReady: true,
    configured: cfg.configured,
    model: cfg.model,
    roleProfile: { key: profile.key, label: profile.label },
    suggestedQuestions: profile.suggestedQuestions,
    conversations: assertDb(res, "Loading AI conversations").data || [],
  };
}

export async function createConversation(ctx, body = {}) {
  const title = body?.title ? String(body.title).trim() : "New conversation";
  return one(
    ctx.supabase
      .from("ai_conversations")
      .insert({
        user_id: ctx.user.id,
        title: title.slice(0, 120) || "New conversation",
        role_context: ctx.role,
      })
      .select("id, title, role_context, message_count, last_message_at, created_at, updated_at"),
    "Conversation"
  );
}

export async function getConversation(ctx, conversationId) {
  const conversation = await one(
    ctx.supabase
      .from("ai_conversations")
      .select("id, title, role_context, message_count, last_message_at, created_at, updated_at")
      .eq("id", conversationId)
      .eq("user_id", ctx.user.id),
    "Conversation"
  );

  const msgs = assertDb(
    await ctx.supabase
      .from("ai_messages")
      .select("id, conversation_id, role, content, metadata, created_at")
      .eq("conversation_id", conversationId)
      .eq("user_id", ctx.user.id)
      .order("created_at", { ascending: true })
      .limit(200),
    "Loading conversation messages"
  ).data || [];

  return { conversation, messages: msgs };
}

export async function renameConversation(ctx, conversationId, body) {
  return one(
    ctx.supabase
      .from("ai_conversations")
      .update({ title: String(body.title).trim().slice(0, 120) })
      .eq("id", conversationId)
      .eq("user_id", ctx.user.id)
      .select("id, title, role_context, message_count, last_message_at, created_at, updated_at"),
    "Conversation"
  );
}

export async function deleteConversation(ctx, conversationId) {
  const res = assertDb(
    await ctx.supabase
      .from("ai_conversations")
      .delete()
      .eq("id", conversationId)
      .eq("user_id", ctx.user.id)
      .select("id"),
    "Deleting conversation"
  );
  if (!res.data?.length) throw notFound("Conversation");
}

export async function clearConversation(ctx, conversationId) {
  // Confirm ownership first
  await one(
    ctx.supabase.from("ai_conversations").select("id").eq("id", conversationId).eq("user_id", ctx.user.id),
    "Conversation"
  );
  assertDb(
    await ctx.supabase.from("ai_messages").delete().eq("conversation_id", conversationId).eq("user_id", ctx.user.id),
    "Clearing conversation messages"
  );
  return one(
    ctx.supabase
      .from("ai_conversations")
      .update({ message_count: 0, last_message_at: new Date().toISOString() })
      .eq("id", conversationId)
      .eq("user_id", ctx.user.id)
      .select("id, title, role_context, message_count, last_message_at, created_at, updated_at"),
    "Conversation"
  );
}

/**
 * Send a user prompt inside an owned conversation:
 *   1. Verify ownership & fetch recent conversation history.
 *   2. Retrieve authorized live ProjectVault context via RLS-scoped client.
 *   3. Call Gemini via reusable backend service.
 *   4. Persist both user & assistant messages, auto-title first turn, update stats.
 */
export async function sendMessage(ctx, conversationId, body, deps = {}) {
  const conversation = await one(
    ctx.supabase
      .from("ai_conversations")
      .select("id, title, role_context, message_count, last_message_at, created_at, updated_at")
      .eq("id", conversationId)
      .eq("user_id", ctx.user.id),
    "Conversation"
  );

  const historyRes = assertDb(
    await ctx.supabase
      .from("ai_messages")
      .select("role, content")
      .eq("conversation_id", conversationId)
      .eq("user_id", ctx.user.id)
      .order("created_at", { ascending: false })
      .limit(HISTORY_WINDOW),
    "Loading recent history"
  );
  const history = (historyRes.data || []).reverse();

  const roleProfile = getRoleProfile(ctx.role);
  const liveContextText = deps.retrieveContext
    ? await deps.retrieveContext(ctx)
    : await retrieveAuthorizedContext(ctx);

  const systemInstruction = buildSystemInstruction({
    roleProfile,
    userDisplayName: ctx.profile?.full_name || roleProfile.label,
    liveContextText,
  });

  // Call Gemini BEFORE committing user+assistant turns so transient API failures
  // don't leave duplicate orphan messages when the user clicks Retry.
  const aiReply = await (deps.generateReply || generateGeminiReply)({
    systemInstruction,
    history,
    userMessage: body.content,
  });

  const userMessage = await one(
    ctx.supabase
      .from("ai_messages")
      .insert({
        conversation_id: conversationId,
        user_id: ctx.user.id,
        role: "user",
        content: body.content,
        metadata: {},
      })
      .select("id, conversation_id, role, content, metadata, created_at"),
    "User message"
  );

  const assistantMessage = await one(
    ctx.supabase
      .from("ai_messages")
      .insert({
        conversation_id: conversationId,
        user_id: ctx.user.id,
        role: "assistant",
        content: aiReply.text,
        metadata: { model: aiReply.model, usage: aiReply.usage || null },
      })
      .select("id, conversation_id, role, content, metadata, created_at"),
    "Assistant message"
  );

  const isDefaultTitle = !conversation.title || conversation.title === "New conversation";
  const nextTitle = isDefaultTitle && Number(conversation.message_count || 0) === 0
    ? deriveTitle(body.content)
    : conversation.title;

  const updatedConversation = await one(
    ctx.supabase
      .from("ai_conversations")
      .update({
        title: nextTitle,
        message_count: Number(conversation.message_count || 0) + 2,
        last_message_at: assistantMessage.created_at || new Date().toISOString(),
      })
      .eq("id", conversationId)
      .eq("user_id", ctx.user.id)
      .select("id, title, role_context, message_count, last_message_at, created_at, updated_at"),
    "Conversation"
  );

  return {
    conversation: updatedConversation,
    userMessage,
    assistantMessage,
  };
}
